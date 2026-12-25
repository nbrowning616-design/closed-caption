# Release-gate verification, round 4 — Closed Caption (cc2), Dec 25 2026

Scope: verify the round-3 fixes named in `qa/RULINGS_R3.md` (REVIEW3_GAME 1 and 2; REVIEW3_ENG N1, N2, N3), re-run every
check, then one fresh read of `server.js` and `engine.js` end to end with a single question: what would break a real night.
Every line was re-derived from the code or from runs made for this review (scratch under `/home/claude/lab/`). No repo file
other than this one was written.

## 1. Verification

| # | Item | Status | Evidence |
|---|---|---|---|
| GAME 1 (must) | Host's Next came alive 500 ms into the open Caption of the Night vote | **Fixed** | `public/app.js:73-77`: `const hold = attrs.disabled ? {} : holdAttrs(g); return Primary(label, onclick, Object.assign({}, attrs, hold, attrs.disabled ? { disabled: true } : {}));` — a button disabled for its own reason carries no `data-enable-at`, so `onTick` (`app.js:293-295`) never re-enables it. Caller: `app.js:1037` `StepBtn(g, 'Next', next, { disabled: step === 2 && voteOpen })`. e2e assertion `the host’s Next is disabled while the vote is open` (`qa/e2e.mjs:991`) passed in the 390×844 run (0 failures, 51 screens). |
| GAME 2 (should) | Two verdict lines misstated the game | **Fixed** | `public/verdicts.js:120` "Finished last and wrote the one fake the winner fell for. Partial credit." · `:42` "Won, and laughed at your own fake before anyone else could. We heard." `grep -n "stole\|read your own"` over `verdicts.js` returns nothing. (Line 42 differs in wording from the reviewer's suggestion but carries the same meaning and no unchecked count.) |
| ENG N1 (must) | Malformed frame on a refused 21st-per-address socket crashed the service | **Fixed** | `server.js:418` `ws.on('error', …)` is attached right after `ws.pid = null; ws.code = null;` and before the cap check at `:419-420`. Regression test `test/server.test.js` (last test, "REVIEW3_ENG N1"): 20 open sockets, a raw 21st sends an RSV1 frame and an unmasked frame, then a fresh socket must still get `welcome`. **The test bites**: in a scratch copy (`/home/claude/lab/n1_revert/`) with the listener moved back below the cap check, the same test fails with `uncaught RangeError: Invalid WebSocket frame: RSV1 must be clear` (`WS_ERR_UNEXPECTED_RSV_1`); with the shipped order it passes. Note: the refused socket also returns before `ws.on('close')`, which is correct — its count was never added to `socketsPerIp`. |
| ENG N2 (should) | No connect watchdog | **Fixed** | `public/net.js:52` `CONNECT_MS = 10000`; `:101-103` `setTimeout(() => { if (sock === ws && sock.readyState === 0) { dropSocket(); scheduleReconnect(); } }, CONNECT_MS)`; cleared on `open` (`:105`) and `close` (`:126`). Traced the abandon path: `dropSocket()` sets `ws = null` and closes the CONNECTING socket; its `close` event hits `sock !== ws` and returns, so no second `scheduleReconnect`; `connect()`'s early return (`:94`) does not fire because `ws` is null. Backoff keeps growing (`:139`), capped at 15 s. |
| ENG N3 (should) | Node keep-alive 5 s behind the proxy | **Fixed** | `server.js:113-114` `server.keepAliveTimeout = 65000; server.headersTimeout = 66000;` directly after `http.createServer(app)`. Ordering is right (`headersTimeout` > `keepAliveTimeout`; Node's `requestTimeout` default 300 s stays above both). |

## 2. Runs

| Check | Result |
|---|---|
| `node --check` on every `.js` / `.mjs` outside `node_modules` (root, `public/`, `public/dev/`, `test/`, `qa/`, `tools/`) | all clean, no output |
| `npm test` (Node 22.24.0) | **96/96 pass**, 6.5 s (`/home/claude/lab/r4_npmtest.log`); the new one is the N1 regression test |
| `node qa/e2e.mjs 390x844` | **All green**, 51 screens in `qa/e2e/390x844/`, exit 0 (`/home/claude/lab/r4_e2e_4p.log`). Includes server restart + restore, and the muted-socket step: "Lee’s socket muted for 60 s" → **"reseated after 50 s"** (03:48:22 → 03:49:12). The vote-open Next assertion passed. |
| `node qa/e2e.mjs 390x844 --players 8` | **All green**, 10 screens in `qa/e2e/390x844-8p/`, exit 0 (`/home/claude/lab/r4_e2e_8p.log`) |
| Console errors | The e2e collects `pageerror` and `console.error` on every phone (`qa/e2e.mjs:95-96`) and fails the run on any that is not a WebSocket/net error during the deliberate restart (`:1058-1061`). Both runs green ⇒ no console errors on any phone. |
| Coordinator note | A `pkill -f "node server.js"` from the main session at ~03:45 UTC did not touch these runs: both started at 03:46 and 03:49 on their own ports (38355, 44809) and finished clean. No re-run was needed. |

## 3. Fresh hunt (`server.js` 1–562 and `engine.js` 1–826, read end to end once more)

No new blocker. No new must. One should and two notes.

**S1. should — The ending has no "move on without the host".** `engine.js:536` every ending step (0 → 1 → 2 → 3) is the host's
alone; `dealerAway` / `moverId` (`engine.js:77-91`) cover only `DEALER_PHASES` (read, steal, stolen, flip, reveal, scores), and
`settle` (`:712-715`) re-hosts only once the host is *gone* (`GONE_MS` = 15 min, `:28`). So if the host's phone dies, locks in a
pocket or walks to the kitchen at the ending, the other phones sit on "Waiting for Nick." (`app.js:1038`) for up to 15 minutes with
no button anywhere, and the Caption of the Night is never shown. The night's scores were already on the last `scores` screen, so
this spoils the ceremony, not the game — should, not must. Fix (small, same pattern as the dealer): in `engine.js` add
`const hostAway = (game, now) => game.phase === 'ending' && game.step < 3 && (() => { const h = player(game, game.hostId); return !h || h.gone || offFor(h, now) >= DEALER_AWAY_MS; })();`
and in `next()` (`:536`) accept `a.pid === game.hostId || (hostAway(game, now) && a.pid === firstOnSeat(game))` where `firstOnSeat`
is the first seated, connected, non-host player; add `if (p.id === game.hostId && game.phase === 'ending') tick(base + DEALER_AWAY_MS)`
to `nextDeadline` (`:738-744`) so the moment is broadcast; expose `hostAway`/the mover in `viewFor` and let `app.js:1038` render
`Move on without <host>` for that phone. Test: host disconnects at ending step 1, advance `now` by 120 s, the first other seat's
`next` from `ending:1` is accepted.

Notes (no action needed):
- `server.js:499-506` (`leave`): on a refused leave the socket is put back in `room.sockets` but `ws.pid`/`ws.code` are nulled,
  which would leave a ghost. Unreachable in practice: `leave` fails only for a pid not at the table (`engine.js:249`), and `act()`
  (`server.js:228-232`) already unseats any socket whose seat was pruned. Left as is.
- Two or more framed captions and nobody votes within 45 s: `resolveNight` leaves `nightWinners` empty and step 3 falls back to
  "<game winner> took it." (`app.js:1030-1031`); the vote screen says "No votes." (`:1011`). Reasonable, not a defect.

Re-checked and sound: every overdue clock/beat in `nextDeadline` (`engine.js:730-733`) moves the phase, so a restored room cannot
spin; housekeeping ticks are future-only (`:737`); `schedule` compares rooms by object (`server.js:202,207`); `restore` refuses a
copy whose `createdAt` differs (`:382`); `unseal` caps at `MAX_PAYLOAD` and six hours (`:161,166`); the per-address counter is only
incremented after the cap check and decremented on `close` (`:419-421,432-433`); `shutdown` seals every room before exit (`:540`).

## 4. Verdict

**SHIP** — all five round-3 items are fixed with evidence, the N1 regression test is proven to fail on the old code, 96/96 tests,
both e2e runs green with the reseat step at 50 s and no console errors; the one new finding (S1, host away at the ending) is a
should for the next pass, not a release blocker.
