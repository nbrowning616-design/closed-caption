// Table-mates for a solo test: `node qa/bot.mjs <wss://host> <CODE> <Name> [Name2 ...]`
// Each bot joins the room, writes a fake, bets, steals when dealing, taps the table through the reveal at a human pace
// (never before the server lets the dealer move on: `nextAt`), votes for which fake gets framed, and plays again when the
// host does. Ctrl-C to leave.
// To test the bots or the server alone: BOT_PACE=0.1 thinks ten times faster (the table's holds still hold), and BOT_HERD=1
// bets everyone on the same caption, so that some fakes beat the real one and the night ends with a vote.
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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const PACE = Number(process.env.BOT_PACE) > 0 ? Number(process.env.BOT_PACE) : 1, HERD = process.env.BOT_HERD === '1';
const delay = (ms) => wait(ms * PACE);

function bot(name, create = false) {
  const url = base.replace(/\/$/, '') + '/ws';
  let ws, me = null, cid = 0, last = '', busy = false, seat = null, skew = 0, latest = null, acted = null, sent = false;
  const send = (m) => { sent = true; if (ws && ws.readyState === 1) ws.send(JSON.stringify({ ...m, cid: `${name}_${++cid}` })); };
  const log = (...a) => console.log(new Date().toISOString().slice(11, 19), name, ...a);
  const connect = () => {
    ws = new WebSocket(url);
    ws.on('open', () => send({ type: 'hello', join: 'qa-bot-' + Math.random().toString(36).slice(2).padEnd(12, 'x'), name, code: create ? null : code, create, seat, seen: [], career: null, via: 'code' }));
    ws.on('message', (d) => { try { onMsg(JSON.parse(String(d))); } catch (e) { log('bad message', e.message); } });
    ws.on('close', () => { log('socket closed, reconnecting'); setTimeout(connect, 2000); });
    ws.on('error', (e) => log('error', e.message));
  };
  const onMsg = async (m) => {
    if (m.type === 'seat') { seat = m.seat || { pid: m.pid, key: m.key }; return; }
    if (m.type === 'error') { log('refused:', m.message); acted = null; setTimeout(() => { if (!pending) pending = latest; run(); }, 500); return; }   // look again, and try again if it is still ours to do
    if (m.type === 'caption_check') { send({ type: 'caption', text: m.text || lastCaption, cartoonId: lastCard, keep: true }); return; }
    if (m.type !== 'state') return;
    me = m.you; const g = m.game; if (m.now) skew = m.now - Date.now(); if (create && code === 'NEW') { code = g.code; }
    const key = `${g.phase}:${g.step}:${g.flipped ? 'f' : ''}:${g.round}:${g.gameNo || 0}:${g.cartoon ? g.cartoon.id : ''}:${!!(g.ending && g.ending.voteOpen)}`;   // a skip deals another cartoon in the same round
    const my = g.players.find((p) => p.id === me) || {};
    const dealer = g.dealerId === me, host = g.hostId === me;
    if (key !== last) { last = key; log(`round ${g.round}`, g.phase === 'flip' && g.flipped ? 'flipped' : g.phase === 'ending' ? `ending:${g.step}` : g.phase, dealer ? '(dealing)' : ''); if (host) tell(g); }
    pending = latest = { g, my, dealer, host, key };
    await run();
  };
  // What the host's bot sees of framing, for whoever reads the log: who beat the real caption, and how the night ends
  const tell = (g) => {
    if (g.phase === 'votes') log('beat the real one:', g.captions.filter((c) => c.beat).length, 'of', g.captions.length);
    if (g.phase !== 'ending') return;
    const e = g.ending || {}, f = e.framed;
    log(`beat ${e.beatCount}, finalists ${(e.finalists || []).length}, vote ${e.voteOpen ? 'open' : 'not open'}, framed`, f ? `${f.author}’s (${f.votes} of ${f.cast}${f.tied ? ', tied' : ''})` : 'none yet');
  };
  const run = async () => {
    if (busy) return;
    busy = true;
    // One action a step: the states that arrived while this bot was thinking still ask for what it has just done
    try { while (pending) { const p = pending; pending = null; if (p.key === acted) continue; sent = false; await act(p.g, p.my, p.dealer, p.host); if (sent) acted = p.key; } } finally { busy = false; }
  };
  let pending = null;
  let lastCaption = '', lastCard;
  // The dealer's tap: a human pause, and never inside the step's hold
  const tapNext = async (g, from, ms) => {
    const hold = g.nextAt ? g.nextAt - (Date.now() + skew) + 200 : 0;
    await wait(Math.max(ms * PACE, hold)); send({ type: 'next', from });
  };
  const act = async (g, my, dealer, host) => {
    const ph = g.phase;
    if (ph === 'lobby' && host && create && g.players.length >= 3 && g.round <= 1) { await delay(1500); send({ type: 'settings', length: 'once' }); send({ type: 'settings', timer: 60 }); await delay(500); send({ type: 'start' }); return; }
    if (ph === 'write' && !my.wrote) { await delay(4000 + rnd(9000)); lastCaption = pick(FAKES); lastCard = g.cartoon ? g.cartoon.id : undefined; send({ type: 'caption', text: lastCaption, cartoonId: lastCard }); return; }
    if (ph === 'read' && dealer) return tapNext(g, 'read', 9000 + 1500 * (g.captions || []).length);
    if (ph === 'bets' && !my.placed) {
      await delay(5000 + rnd(10000));
      const opts = (g.captions || []).filter((c) => !c.mine).map((c) => c.key);
      if (!opts.length) return;
      const n = Math.random() < 0.7 ? 2 : 1; const chips = [];
      if (HERD) { const list = g.captions, k = list[g.round % list.length].key; chips.push(opts.includes(k) ? k : pick(opts)); }
      else for (let i = 0; i < n; i++) chips.push(Math.random() < 0.25 && chips.length ? chips[0] : pick(opts));
      send({ type: 'bet', chips }); return;
    }
    if (ph === 'steal' && dealer) {
      await delay(3000 + rnd(3000));
      const chips = (g.captions || []).flatMap((c) => (c.chips || []).filter((ch) => ch.ownerId !== me));
      if (chips.length) send({ type: 'steal', chipId: pick(chips).id }); return;
    }
    if (ph === 'stolen' && dealer) return tapNext(g, 'stolen', 3500);              // turns the Closed Caption over
    if (ph === 'flip' && dealer && !g.flipped) return tapNext(g, 'flip', 2500);     // only when there was no chip to take
    if (ph === 'flip' && dealer) return tapNext(g, 'flipped', 6000 + rnd(2000));    // the turned Closed Caption, full screen
    if (ph === 'late' && my.chipsLeft > 0 && !my.placed) {
      await delay(3000 + rnd(5000));
      const opts = (g.captions || []).filter((c) => !c.mine).map((c) => c.key);
      if (Math.random() < 0.5 && opts.length) send({ type: 'bet', chips: [pick(opts)] }); else send({ type: 'pass' }); return;
    }
    if (ph === 'closed' && dealer) return tapNext(g, 'closed', 4000 + rnd(3000));   // the whole board, betting over
    if (ph === 'real' && dealer) return tapNext(g, 'real', 7000 + rnd(2000));       // the real caption, alone
    if (ph === 'votes' && dealer) return tapNext(g, 'votes', 8000 + rnd(4000));     // who wrote what
    if (ph === 'scores' && dealer) return tapNext(g, 'scores', 10000 + rnd(5000));
    if (ph === 'ending') {
      const e = g.ending || {};
      if (g.step === 2 && e.voteOpen && !(e.finalists || []).some((f) => f.myVote)) {
        const opts = (e.finalists || []).filter((f) => f.authorId !== me);   // two or three, never one's own
        if (opts.length) { await delay(2000 + rnd(4000)); const f = pick(opts); send({ type: 'finale_vote', cartoonId: f.cartoonId, caption: f.caption }); }
      }
      if (host && g.step < 3) { await delay(10000); if (!(g.step === 2 && e.voteOpen)) send({ type: 'next', from: `ending:${g.step}` }); }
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
