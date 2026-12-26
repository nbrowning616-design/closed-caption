// Table-mates for a solo test: `node qa/bot.mjs <wss://host> <CODE> <Name> [Name2 ...]`
// Each bot joins the room, writes a fake, bets, steals when dealing, taps through its own reveals at a human pace,
// applauds now and then, votes, and plays again when the host does. Ctrl-C to leave.
import WebSocket from 'ws';
let [,, base, code, ...names] = process.argv;
if (!base || !code || !names.length) { console.log('usage: node qa/bot.mjs wss://host CODE Name [Name...]'); process.exit(1); }
const FAKES = [
  'It was like this when I got here.', 'He says it builds character.', 'We talked about this.',
  'Same time next week, then.', 'Nobody told me there would be a quiz.', 'I was told there would be cake.',
  'It seemed smaller in the brochure.', 'This is the quiet one.', 'He does this every Thursday.',
  'Don’t look at me. I voted against it.', 'The committee has concerns.', 'That’s not the bad news.',
  'We’re calling it a pilot program.', 'I liked the old one.', 'It’s fine. It’s all fine.',
  'He insists it’s a phase.', 'She started it.', 'Well, that explains the invoice.',
  'I’m told it’s traditional.', 'This is why we can’t have nice things.',
];
const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

function bot(name, create = false) {
  const url = base.replace(/\/$/, '') + '/ws';
  let ws, me = null, cid = 0, last = '', busy = false, seat = null;
  const send = (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ ...m, cid: `${name}_${++cid}` })); };
  const log = (...a) => console.log(new Date().toISOString().slice(11, 19), name, ...a);
  const connect = () => {
    ws = new WebSocket(url);
    ws.on('open', () => send({ type: 'hello', name, code: create ? null : code, create, seat, seen: [], career: null, via: 'code' }));
    ws.on('message', (d) => { try { onMsg(JSON.parse(String(d))); } catch (e) { log('bad message', e.message); } });
    ws.on('close', () => { log('socket closed, reconnecting'); setTimeout(connect, 2000); });
    ws.on('error', (e) => log('error', e.message));
  };
  const onMsg = async (m) => {
    if (m.type === 'seat') { seat = m.seat || { pid: m.pid, key: m.key }; return; }
    if (m.type === 'error') { log('refused:', m.message); return; }
    if (m.type === 'caption_check') { send({ type: 'caption', text: m.text || lastCaption, keep: true }); return; }
    if (m.type !== 'state') return;
    me = m.you; const g = m.game; if (create && code === 'NEW') { code = g.code; }
    const key = `${g.phase}:${g.step}:${g.round}:${g.gameNo || 0}`;
    const my = g.players.find((p) => p.id === me) || {};
    const dealer = g.dealerId === me, host = g.hostId === me;
    if (key !== last) { last = key; log(g.phase, g.step ?? '', dealer ? '(dealing)' : ''); }
    pending = { g, my, dealer, host };
    if (busy) return;
    busy = true;
    try { while (pending) { const p = pending; pending = null; await act(p.g, p.my, p.dealer, p.host); } } finally { busy = false; }
  };
  let pending = null;
  let lastCaption = '';
  const act = async (g, my, dealer, host) => {
    const ph = g.phase;
    if (ph === 'lobby' && host && create && g.players.length >= 3 && g.round <= 1) { await delay(1500); send({ type: 'settings', length: 'once' }); send({ type: 'settings', timer: 60 }); await delay(500); send({ type: 'start' }); return; }
    if (ph === 'write' && !my.wrote) { await delay(4000 + rnd(9000)); lastCaption = pick(FAKES); send({ type: 'caption', text: lastCaption }); return; }
    if (ph === 'read' && dealer) { await delay(9000 + 1500 * (g.captions || []).length); send({ type: 'next', from: 'read' }); return; }
    if (ph === 'bets' && !my.placed) {
      await delay(5000 + rnd(10000));
      const opts = (g.captions || []).filter((c) => !c.mine).map((c) => c.key);
      if (!opts.length) return;
      const n = Math.random() < 0.7 ? 2 : 1; const chips = [];
      for (let i = 0; i < n; i++) chips.push(Math.random() < 0.25 && chips.length ? chips[0] : pick(opts));
      send({ type: 'bet', chips }); return;
    }
    if (ph === 'steal' && dealer) {
      await delay(3000 + rnd(3000));
      const chips = (g.captions || []).flatMap((c) => (c.chips || []).filter((ch) => ch.ownerId !== me));
      if (chips.length) send({ type: 'steal', chipId: pick(chips).id }); return;
    }
    if (ph === 'stolen' && dealer) { await delay(3500); send({ type: 'next', from: 'stolen' }); return; }
    if (ph === 'flip' && dealer && !g.flipped) { await delay(2500); send({ type: 'next', from: 'flip' }); return; }
    if (ph === 'late' && my.chipsLeft > 0 && !my.placed) {
      await delay(3000 + rnd(5000));
      const opts = (g.captions || []).filter((c) => !c.mine).map((c) => c.key);
      if (Math.random() < 0.5 && opts.length) send({ type: 'bet', chips: [pick(opts)] }); else send({ type: 'pass' }); return;
    }
    if (ph === 'reveal' && dealer) { await delay(6000 + rnd(3000)); send({ type: 'next', from: `reveal:${g.step}` }); return; }
    if (ph === 'reveal' && !dealer && Math.random() < 0.08) {
      const c = (g.captions || [])[g.step]; if (c && !c.mine && c.revealed && c.real === false && !c.bravoMine) send({ type: 'bravo', key: c.key, on: true });
      await delay(2000); return;
    }
    if (ph === 'scores') {
      if (Math.random() < 0.3) { const c = pick((g.captions || []).filter((x) => !x.mine && x.real === false)); if (c && !c.bravoMine) send({ type: 'bravo', key: c.key, on: true }); }
      if (dealer) { await delay(12000 + rnd(6000)); send({ type: 'next', from: 'scores' }); } else await delay(3000);
      return;
    }
    if (ph === 'ending') {
      const e = g.ending || {};
      if (g.step === 2 && e.voteOpen && !(e.framed || []).some((f) => f.myVote)) {
        const opts = (e.framed || []).filter((f) => f.authorId !== me);
        if (opts.length) { await delay(2000 + rnd(4000)); const f = pick(opts); send({ type: 'finale_vote', cartoonId: f.cartoonId, caption: f.caption }); }
      }
      if (host) { await delay(10000); if (!(g.step === 2 && e.voteOpen)) send({ type: 'next', from: `ending:${g.step}` }); }
      else await delay(3000);
      return;
    }
    await delay(1500);
  };
  connect();
}
// `node qa/bot.mjs <url> NEW Host Sam Dana` makes the first bot host a new room (test of the bots themselves)
if (code === 'NEW') { let got = false; const orig = console.log; bot(names[0], true); setTimeout(() => { for (const n of names.slice(1)) bot(n); }, 2500); }
else for (const n of names) bot(n);
