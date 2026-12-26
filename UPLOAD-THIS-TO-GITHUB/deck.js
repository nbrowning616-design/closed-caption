// deck.js — the cartoons: cards.json + card_meta.json (+ public/living/index.json when it exists), and the choosing.
//
// Deck rules (BRIEF §2): deal only cartoons this table's phones haven't seen, recycle only when necessary; drift
// easy → medium → hard across a game; never two of the same tag in a row; no repeats within a game; honor the
// deck flags (Family = neither adult nor spicy, Standard = not spicy, Everything = all).
// Richness (owner, Dec 2026): sparse drawings test badly. Every card carries `detail` 1..3 (qa/richness.csv + eye
// review); `broken` cards are never dealt, cards under MIN_DETAIL are out of the deck, and among the rest the
// richest (detail 3) are dealt before detail 2 — richness first, then the level drift.
'use strict';
const fs = require('fs');
const path = require('path');

const LEVELS = ['easy', 'medium', 'hard'];
const DECKS = ['family', 'standard', 'everything'];
const MIN_DETAIL = 2;      // detail-1 (sparse / minimal) cartoons stay out of every deck
const DETAILS = [1, 2, 3];

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, file), 'utf8')); } catch (e) { return fallback; }
}

const META = readJson('card_meta.json', {});
const LIVING = readJson(path.join('public', 'living', 'index.json'), null);   // absent today; tolerated

// A living entry may be { "878": {bg, m, cx, cy} } or a list of { id, bg, m, cx, cy }
function livingFor(id) {
  if (!LIVING) return null;
  const e = Array.isArray(LIVING) ? LIVING.find(x => x && Number(x.id) === id) : LIVING[String(id)];
  if (!e) return null;
  return {
    bg: typeof e.bg === 'string' ? e.bg : `card_${id}_bg.jpg`,
    m: typeof e.m === 'string' ? e.m : `card_${id}_m.png`,
    cx: Number.isFinite(Number(e.cx)) ? Number(e.cx) : 0.5,
    cy: Number.isFinite(Number(e.cy)) ? Number(e.cy) : 0.5,
  };
}

const CARDS = (readJson('cards.json', []) || []).filter(c => c && Number.isInteger(c.id) && c.image && c.correct).map(c => {
  const meta = META[String(c.id)] || {};
  return {
    id: c.id,
    level: LEVELS.includes(c.level) ? c.level : 'medium',
    title: String(c.title || ''),
    image: String(c.image),
    video: typeof c.video === 'string' && c.video ? c.video : null,
    correct: String(c.correct),
    adult: !!c.adult,
    spicy: !!c.spicy,
    detail: DETAILS.includes(c.detail) ? c.detail : 2,
    broken: !!c.broken,
    tags: Array.isArray(meta.tags) ? meta.tags.map(String) : [],
    living: livingFor(c.id),
  };
});
const BY_ID = new Map(CARDS.map(c => [c.id, c]));

function allowed(deckSetting) {
  const d = DECKS.includes(deckSetting) ? deckSetting : 'standard';
  const dealable = CARDS.filter(c => !c.broken && c.detail >= MIN_DETAIL);
  if (d === 'everything') return dealable;
  if (d === 'standard') return dealable.filter(c => !c.spicy);
  return dealable.filter(c => !c.adult && !c.spicy);
}

// Which level the game wants now: the first third easy, the middle medium, the last third hard
function wantedLevel(progress) {
  const p = Math.max(0, Math.min(1, Number(progress) || 0));
  return p < 1 / 3 ? 'easy' : p < 2 / 3 ? 'medium' : 'hard';
}
const levelDistance = (a, b) => Math.abs(LEVELS.indexOf(a) - LEVELS.indexOf(b));

// pick(game, rng): the next card for this table. Reads game.settings.deck, game.usedCardIds, the seated players'
// `seen` lists, the previous cartoon's tags and game.deckProgress (0..1). Returns null only when the deck is empty.
// FORCE_CARD_IDS=878,1000 (tests only): the first deals of every game are these cards, in order, when the deck allows them
const FORCED = String(process.env.FORCE_CARD_IDS || '').split(',').map(s => Number(s.trim())).filter(Number.isInteger);
function pick(game, rng = Math.random) {
  const used = new Set(game.usedCardIds || []);
  if (FORCED.length) {
    const f = FORCED.map(byId).find(c => c && !used.has(c.id) && allowed(game.settings && game.settings.deck).includes(c));
    if (f) return f;
  }
  let pool = allowed(game.settings && game.settings.deck).filter(c => !used.has(c.id));
  if (!pool.length) return null;

  // How many of the table's phones have seen each card (unseen first; recycle the least seen)
  const seenCount = new Map();
  for (const p of game.players || []) {
    if (p.gone) continue;
    for (const id of new Set(p.seen || [])) seenCount.set(id, (seenCount.get(id) || 0) + 1);
  }
  const fewestSeen = Math.min(...pool.map(c => seenCount.get(c.id) || 0));
  pool = pool.filter(c => (seenCount.get(c.id) || 0) === fewestSeen);

  // Not the same tag as the last cartoon, unless that leaves nothing
  const prevTags = new Set(game.cartoon && game.cartoon.tags ? game.cartoon.tags : []);
  if (prevTags.size) {
    const fresh = pool.filter(c => !c.tags.some(t => prevTags.has(t)));
    if (fresh.length) pool = fresh;
  }

  // The richest drawings first (detail 3 before 2), then the nearest level to the one the game wants now
  const richest = Math.max(...pool.map(c => c.detail));
  pool = pool.filter(c => c.detail === richest);
  const want = wantedLevel(game.deckProgress);
  const nearest = Math.min(...pool.map(c => levelDistance(c.level, want)));
  pool = pool.filter(c => levelDistance(c.level, want) === nearest);

  return pool[Math.floor(rng() * pool.length)] || null;
}

const byId = (id) => BY_ID.get(Number(id)) || null;

module.exports = { CARDS, LEVELS, DECKS, MIN_DETAIL, allowed, pick, byId, wantedLevel, livingFor };
