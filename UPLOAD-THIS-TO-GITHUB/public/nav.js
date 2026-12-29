// nav.js — the phone's own Back button. Every side screen (Host, Join, How to play, the Gallery) and the enlarged cartoon has
// one history entry of its own, so Back closes the thing on top instead of leaving the site. A game sits on one entry too:
// Back at a table never leaves it, the app is asked what to do (it asks "Leave the table?").
//
// The app says how deep it is (`depth()`: 0 on the first screen); the history follows it. Nothing else calls pushState.
//   const nav = startNav({ depth, back });   back(): the person pressed Back once, close one layer
//   nav.sync()                               after any change of screen (render() calls it)
// The address belongs to the app, not to an entry: an entry is pushed at the address on show, and after a Back the address
// that was on show is put back, so a room stays /g/CODE and a phone that left its table does not land on the old link.
export function startNav({ depth, back }, win = window) {
  const H = win.history, L = win.location;
  const mark = (s) => (s && typeof s.cc === 'number' ? s.cc : null);
  let floor = mark(H.state) || 0;   // a reload keeps the entry it was on; what lies under it is not ours to count
  let at = floor;
  let url = L.href;
  let waiting = null;               // our own history.go() is on its way: its popstate is not a press
  let popping = false;
  const put = (how, href) => { try { H[how]({ cc: at }, '', href); } catch (e) { /* too many entries in a row: Safari refuses */ } };

  function sync() {
    if (popping) return;
    url = L.href;
    if (waiting) return;
    const want = floor + depth();
    while (at < want) { at += 1; put('pushState', url); }
    if (at > want) {
      waiting = setTimeout(() => { waiting = null; const m = mark(H.state); if (m != null) at = m; }, 1000);
      H.go(want - at);
    }
  }
  const path = (href) => href.split('#')[0];
  win.addEventListener('popstate', (e) => {
    const to = mark(e.state);
    if (to == null && !waiting && L.href !== url && path(L.href) === path(url)) {   // a #/… typed in the address bar: a new first screen
      at += 1; floor = at; url = L.href; return;
    }
    const pressed = !waiting;
    const n = at - (to != null ? to : at - 1);
    clearTimeout(waiting); waiting = null;
    at -= n;
    if (path(L.href) !== path(url)) put('replaceState', url);
    if (pressed) {
      popping = true;
      try { for (let i = 0; i < n; i++) back(); } finally { popping = false; }
      if (at < floor) floor = at;
    }
    sync();
  });
  put('replaceState', url);
  sync();
  return { sync };
}
