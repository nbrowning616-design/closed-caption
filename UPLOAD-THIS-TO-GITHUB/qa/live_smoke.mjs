import { chromium } from 'playwright';
const base='https://closed-caption.onrender.com';
const b=await chromium.launch(); const errs=[];
const mk=async()=>{const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const p=await c.newPage();p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});return p;};
const host=await mk(); await host.goto(base+'/'); await host.click('button:has-text("Host a game")'); await host.fill('#name','Nick'); await host.click('button:has-text("Open a room")');
await host.waitForTimeout(1500); const code=await host.evaluate(()=>(document.body.innerText.match(/\b[A-Z]{4}\b/)||[])[0]); console.log('room',code);
const gs=[]; for(const n of ['Sam','Dana']){const p=await mk(); await p.goto(`${base}/g/${code}`); await p.fill('#name',n); await p.click('button:has-text("Join")'); gs.push(p);}
await host.waitForTimeout(1000); await host.click('button:has-text("Start")'); await host.waitForTimeout(2500);
await host.screenshot({path:'/home/claude/lab/live_write.png'}); console.log('phase text:', (await host.innerText('body')).slice(0,80).replace(/\n/g,' | '));
await host.waitForTimeout(6000); await host.screenshot({path:'/home/claude/lab/live_write7.png'});
for(const p of [host,...gs]) await p.click('button:has-text("Leave")').catch(()=>{});
console.log('errors',errs); await b.close();
