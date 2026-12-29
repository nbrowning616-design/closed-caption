// wake.js — the screen stays on while this phone is in a game (Screen Wake Lock, where the browser has it; silent where not).
//   keepAwake(true)   from the deal to the last screen     keepAwake(false)   in the lobby, and after leaving
// Some browsers want a tap first, and every browser drops the lock when the page is hidden: it is asked for again on the next
// tap and when the page comes back.
let want = false, lock = null, asking = false;

async function take() {
  if (!want || lock || asking || document.hidden || !navigator.wakeLock) return;
  asking = true;
  try {
    const l = await navigator.wakeLock.request('screen');
    l.addEventListener('release', () => { if (lock === l) lock = null; });
    if (want) lock = l; else l.release();
  } catch (e) { /* refused (no tap yet, low battery): the next tap asks again */ }
  asking = false;
}
export function keepAwake(on) {
  if (on === want) return;
  want = on;
  if (on) take(); else if (lock) { const l = lock; lock = null; Promise.resolve(l.release()).catch(() => {}); }
}
document.addEventListener('click', take, true);
document.addEventListener('visibilitychange', take);
