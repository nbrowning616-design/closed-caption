// room.js — what the page knows before the socket does: the room a link arrived at (B12 b) and the Home cover (B17).
//
//   roomFromPage()  → { code, host, heading, note } or null
//       The server renders /g/CODE with window.CC_ROOM = { code: "TLTT", host: "Nick" } (host null when the room is gone
//       or has no host yet); a root page gets null. Without the injection the code still comes from the address, so the
//       Join screen greets a link arrival either way: heading "Nick’s table." (or "Room TLTT." when the host is unknown),
//       the code shown as static text, the name field focused, note "Your first name is all it needs."
//   coverCard()     → { id, image, title }
//       One of six hand-picked detail-1 cards that deck.js keeps out of play (COPY.md lists them), rotating per visit:
//       a visit counter in localStorage (cc.cover), so two phones at one table rarely show the same cover.

const COVERS = [
  { id: 113, image: 'card_113.jpg', title: 'The High Dive' },
  { id: 174, image: 'card_174.jpg', title: 'Night Shift' },
  { id: 243, image: 'card_243.jpg', title: 'Night School' },
  { id: 272, image: 'card_272.jpg', title: 'Shadow' },
  { id: 361, image: 'card_361.jpg', title: 'One More Bag' },
  { id: 404, image: 'card_404.jpg', title: 'Safety First' },
];
export const COVER_IDS = COVERS.map((c) => c.id);

const poss = (f) => (f.endsWith('s') ? `${f}’` : `${f}’s`);
const firstName = (s) => String(s || '').trim().split(/\s+/)[0] || '';

function codeFromPath() {
  const m = location.pathname.match(/^\/g\/([A-Za-z]{4})\/?$/);
  if (m) return m[1].toUpperCase();
  const q = new URLSearchParams(location.search).get('code');
  return q && /^[A-Za-z]{4}$/.test(q) ? q.toUpperCase() : null;
}

export function roomFromPage() {
  const injected = typeof window !== 'undefined' && window.CC_ROOM && typeof window.CC_ROOM === 'object' ? window.CC_ROOM : null;
  const code = String((injected && injected.code) || codeFromPath() || '').toUpperCase().slice(0, 4);
  if (!/^[A-Z]{4}$/.test(code)) return null;
  const host = firstName(injected && injected.host) || null;
  return {
    code,
    host,
    heading: host ? `${poss(host)} table.` : `Room ${code}.`,
    note: 'Your first name is all it needs.',
  };
}

let pick = null;   // one cover per page load; the counter moves on the next visit
export function coverCard() {
  if (pick) return pick;
  let n = 0;
  try {
    n = parseInt(localStorage.getItem('cc.cover') || '', 10);
    if (!Number.isFinite(n) || n < 0) n = Math.floor(Math.random() * COVERS.length);
    localStorage.setItem('cc.cover', String((n + 1) % COVERS.length));
  } catch (e) { n = Math.floor(Math.random() * COVERS.length); }
  pick = COVERS[n % COVERS.length];
  return pick;
}
