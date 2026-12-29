# Closed Caption

A caption game for phones at a table. Everyone sees the same wordless cartoon, writes a fake caption, and bets
on which caption is the real one. A fake that gets more votes than the real one beats it; at the end of the game the best three of those
come back, the table votes, and one is framed.

Rebuilt from scratch in December 2026 to a magazine standard: paper, ink, one serif, one thing to tap per screen.
`BRIEF.md` is the product spec; `PROTOCOL.md` the wire format; `qa/RULINGS_R1.md` the owner's rulings after the
first review round.

## Run

    npm ci
    node server.js            # http://localhost:3000

Env: `PORT`, `RESTORE_KEY` (seals the room copies phones hold; set in Render), `DATA_DIR` (framed captions and the
anonymous tally persist there; unset = memory only), `STATS_KEY` (enables `/stats?k=` and `/upgrades?k=`, the fakes that
beat the real caption).

## Layout

- `server.js` — Express 5 + ws: rooms, seats, timers, sealed-copy restore, rate limits, static files.
- `engine.js` — the pure game: `createGame`, `apply(game, action, now)`, `viewFor(game, pid)`.
- `deck.js`, `cards.json`, `card_meta.json` — the cartoons (584), tags, difficulty; `public/living/` — the
  living-cartoon layers (235 cards) made by `tools/living.py`, named with a content hash (`card_143_bg.5ce919d1.jpg`)
  and listed in `public/living/index.json`.
- `polish.js` — caption tidying; `rating.js` + `public/verdicts.js` — the chess-style rating and the lines.
- `public/` — the phone client: `app.js`, `net.js`, `nav.js` (the Back button), `wake.js` (the screen stays on), `living.js`,
  `zoom.js`, `gallery.js`, `share.js`, `room.js`, `howto.js`, `rules.html`, `style.css`.
- `test/` — `npm test` (node --test, 209 tests). `qa/` — `shots.mjs` (fixture screens), `e2e.mjs` (phones play a
  whole game against the real server at four viewport sizes; it starts the server with `TEST_HOOKS=1`) and `bot.mjs` (bots
  that fill a table, no browser needed). `shots.mjs` and `e2e.mjs` need a browser and have not been run since the
  Dec 29 changes (the rebuilt reveal, one framed a night); `bot.mjs` has.
- `tools/VIDEO_PIPELINE.md` — how to turn a still card into a 5-second acted scene with an image-to-video model;
  the client plays `video` cards already.

## Deploy

The contents of this folder become `UPLOAD-THIS-TO-GITHUB/` in the `closed-caption` repo, and that folder is Render's
**root directory** (set on the Render service). Render reads `render.yaml` from there (`npm ci --omit=dev`, Node 22,
`/healthz`, `RESTORE_KEY` generated once and kept across deploys). The keep-awake workflow,
`.github/workflows/keep-awake.yml`, lives at the **repo root** — not in this folder — and hardcodes
`https://closed-caption.onrender.com/healthz` every 10 minutes. Push to `main` only when `/status` reports no phones —
`../safe_push.sh` waits for that.

After the first deploy, check the log: the first 20 connections print `addr <header> <ip>`; the header should be
`true-client-ip` or `cf-connecting-ip` and the ip a real client address (not a Cloudflare edge), or the per-address
limits are shared by everyone.

Assets under `public/images`, `public/living`, `public/fonts` and `public/icons` are served immutable for a year:
never overwrite one in place. A redrawn cartoon is a new file name in `cards.json`; a regenerated living layer gets a new
content-hashed name from `tools/living.py` (`tools/living_rehash.py` did the one-off migration).

Env for tests only (never in production): `TEST_HOOKS=1`, `DEALER_AWAY_MS`, `FORCE_CARD_IDS`, `HELLO_MS`.
