/* Records the 60-second showcase from the real game using Chrome DevTools
 * screencast frames. No sprites, compositing or fake gameplay frames. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REC = path.join(ROOT, 'tests', 'rec');
fs.mkdirSync(REC, { recursive: true });
const URL = process.env.GAME_URL || 'http://127.0.0.1:4173/src/index.html';
const W = 1280, H = 720;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--hide-scrollbars', '--force-device-scale-factor=1', '--autoplay-policy=no-user-gesture-required']
});
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });

const FILM_CSS = `
#film-bug{position:fixed;top:18px;right:26px;z-index:120;display:flex;align-items:center;gap:11px;
  padding:7px 13px 7px 11px;background:rgba(3,8,13,.91);border:1px solid rgba(242,236,221,.17);
  border-left:3px solid #ff934d;box-shadow:0 10px 30px rgba(0,0,0,.35);color:#f2ecdd;
  font-family:"JetBrains Mono","Microsoft YaHei UI","Microsoft YaHei",monospace;font-size:12px;line-height:1.25;
  letter-spacing:.02em;opacity:0;transform:translateY(-8px);transition:opacity .35s ease,transform .35s ease;white-space:nowrap}
#film-bug.on{opacity:1;transform:translateY(0)}
#film-bug .num{color:#ff934d;font-weight:800;font-size:12px;letter-spacing:.06em}
#film-bug .name{font-weight:700;letter-spacing:.07em;font-size:12.5px}
#film-bug .sep{width:1px;height:13px;background:rgba(242,236,221,.22)}
#film-bug .desc{font-family:"Microsoft YaHei UI","Microsoft YaHei",sans-serif;font-weight:500;color:#b7c2c4;font-size:11.5px;letter-spacing:.04em}
#film-end{position:fixed;inset:0;z-index:900;display:flex;flex-direction:column;align-items:center;justify-content:center;
  background:radial-gradient(ellipse at 50% 42%,rgba(13,29,41,.98) 0%,rgba(3,7,12,.995) 62%,#020509 100%);
  color:#f2ecdd;opacity:0;transition:opacity .7s ease;text-align:center;font-family:"JetBrains Mono","Microsoft YaHei UI",sans-serif}
#film-end.on{opacity:1}
#film-end .kicker{font:700 12px "JetBrains Mono",monospace;letter-spacing:.24em;color:#ff934d;margin-bottom:22px}
#film-end pre{margin:0;font:700 clamp(9px,1.18vw,15px)/1.06 "JetBrains Mono",monospace;color:#f2ecdd;text-shadow:0 0 26px rgba(255,170,110,.2);white-space:pre}
#film-end .cn{margin-top:14px;font:600 17px "Microsoft YaHei UI",sans-serif;letter-spacing:.42em;color:#f2ecdd}
#film-end .cn i{font-style:normal;color:#ff934d;margin:0 4px}
#film-end .tag{margin-top:20px;font:500 16px "Microsoft YaHei UI",sans-serif;letter-spacing:.08em;color:#aeb9bd}
#film-end .tag b{color:#ffb16d;font-family:"JetBrains Mono",monospace;font-weight:800;letter-spacing:.02em}
#film-end .rule{width:min(500px,64vw);height:1px;background:linear-gradient(90deg,transparent,#ff934d 30%,#ff934d 70%,transparent);margin:26px 0 22px;opacity:.65}
#film-end .repo{font:700 21px "JetBrains Mono",monospace;color:#f2ecdd;letter-spacing:.03em}
#film-end .repo span{color:#ff934d}
#film-end .foot{margin-top:20px;font:500 10px "JetBrains Mono",monospace;letter-spacing:.16em;color:#74838b;text-transform:uppercase}
#film-end .foot b{color:#8de7e0;font-weight:700}
`;

async function openPage() {
  const page = await context.newPage();
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
  await page.addStyleTag({ content: FILM_CSS });
  await sleep(1100);
  return page;
}
async function bug(page, num, name, desc) {
  await page.evaluate(({ num, name, desc }) => {
    let el = document.getElementById('film-bug');
    if (!el) { el = document.createElement('div'); el.id = 'film-bug'; document.body.appendChild(el); }
    el.innerHTML = '<span class="num">' + num + '</span><span class="name">' + name + '</span><span class="sep"></span><span class="desc">' + desc + '</span>';
    el.classList.add('on');
  }, { num, name, desc });
}
async function hideBug(page) {
  await page.evaluate(() => { const el = document.getElementById('film-bug'); if (el) el.classList.remove('on'); });
}

async function startRec(page, name) {
  const dir = path.join(REC, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  let ended = false;
  cdp.on('Page.screencastFrame', ev => {
    if (ended) return;
    const t = Date.now();
    const fn = 'f' + String(frames.length).padStart(5, '0') + '.jpg';
    try { fs.writeFileSync(path.join(dir, fn), Buffer.from(ev.data, 'base64')); } catch (e) { return; }
    frames.push({ fn, t });
    cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  return {
    async stop() {
      await sleep(140);
      ended = true;
      await cdp.send('Page.stopScreencast').catch(() => {});
      await cdp.detach().catch(() => {});
      const t0 = frames.length ? frames[0].t : Date.now();
      const meta = { name, width: W, height: H, frames: frames.map(f => ({ file: f.fn, t: (f.t - t0) / 1000 })) };
      fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta));
      const dur = meta.frames.length ? meta.frames[meta.frames.length - 1].t : 0;
      console.log('REC ' + name + ': ' + frames.length + ' frames, ' + dur.toFixed(2) + ' s');
    }
  };
}

// -- 00 TITLE TERMINAL -------------------------------------------------------
{
  const page = await openPage();
  const rec = await startRec(page, '00-title');
  await sleep(1900);
  await page.keyboard.press('Digit2'); await sleep(950);
  await page.keyboard.press('Digit3'); await sleep(950);
  await page.keyboard.press('Digit4'); await sleep(950);
  await page.keyboard.press('Digit5'); await sleep(1250);
  await rec.stop(); await page.close();
}

// -- Map clips: city, plains, desert, coast, ice -----------------------------
const mapClips = [
  { key: '1', name: '01-aurelia', num: '01 / 05', code: 'AURELIA', desc: '暮光都会 · 沿河穿过摩天楼群', dur: 6400 },
  { key: '2', name: '02-verdant', num: '02 / 05', code: 'VERDANT DRIFT', desc: '翠野平原 · 农田、湖泊与晨雾', dur: 6400 },
  { key: '3', name: '03-crimson', num: '03 / 05', code: 'CRIMSON MESA', desc: '赤岩台地 · 阶地砂岩与干涸峡谷', dur: 5800 },
  { key: '4', name: '04-pelagic', num: '04 / 05', code: 'PELAGIC BLUE', desc: '翡翠群岛 · 碧海、浅滩与棕榈', dur: 5800 },
  { key: '5', name: '05-frostspine', num: '05 / 05', code: 'FROSTSPINE', desc: '霜脊极境 · 极夜、冰原与极光', dur: 5900 }
];
for (const m of mapClips) {
  const page = await openPage();
  await page.keyboard.press('Digit' + m.key);
  await sleep(350);
  await page.keyboard.press('Enter');
  await sleep(450);
  await bug(page, m.num, m.code, m.desc);
  await sleep(240);
  const rec = await startRec(page, m.name);
  await page.keyboard.down('KeyF');
  await sleep(m.dur);
  await page.keyboard.up('KeyF');
  await rec.stop();
  const st = await page.evaluate(() => window.HorizonZero.getState());
  console.log('  state', m.name, { speed: st.speedTxt, mach: st.machTxt, state: st.state, score: st.score, crashed: st.crashed });
  await page.close();
}

// -- Supersonic + cockpit (one persistent flight) ----------------------------
{
  const page = await openPage();
  await page.keyboard.press('Digit2'); await sleep(300);
  await page.keyboard.press('Enter'); await sleep(450);
  // Put the jet high over the plains and pre-roll to just below Mach 1.
  await page.evaluate(() => {
    const G = window.HorizonZero._debug();
    G.plane.y = 1650; G.plane.pitch = 0; G.plane.roll = 0;
    window.HorizonZero.simulate(10.0, { thrust: true, dt: 0.016 });
    G.gates.length = 0; G.activeGate = null; G.nextGateS = 1e9; G.toast = null; G.warnLevel = 0;
  });
  await sleep(250);
  await bug(page, '∞ / 05', 'SONIC BARRIER', '按住 F · 从 60 km/h 冲向马赫 1');
  await sleep(200);
  let rec = await startRec(page, '06-supersonic');
  await page.keyboard.down('KeyF');
  await sleep(6500);
  await rec.stop();
  const a = await page.evaluate(() => window.HorizonZero.getState());
  console.log('  state supersonic', { speed: a.speedTxt, mach: a.machTxt, state: a.state, toast: a.toast });
  // Cut to the cockpit while still burning.
  await bug(page, '∞ / 05', 'COCKPIT VIEW', '第一人称 · HUD 俯仰梯随姿态移动');
  await page.keyboard.press('KeyC'); await sleep(380);
  rec = await startRec(page, '07-cockpit');
  await sleep(3900);
  await rec.stop();
  await page.keyboard.up('KeyF');
  // Pause menu.
  await hideBug(page);
  await page.keyboard.press('KeyC'); await sleep(250);
  await page.keyboard.press('KeyP'); await sleep(350);
  rec = await startRec(page, '08-pause');
  await sleep(2200);
  await rec.stop();
  // End card over the paused flight, fully faded in before capture.
  await page.evaluate(() => {
    const logo = [
      ' _   _    ___    ____    ___   _____    ___    _   _ ',
      '| | | |  / _ \\  |  _ \\  |_ _| |__  /   / _ \\  | \\ | |',
      '| |_| | | | | | | |_) |  | |    / /   | | | | |  \\| |',
      '|  _  | | |_| | |  _ <   | |   / /_   | |_| | | |\\  |',
      '|_| |_|  \\___/  |_| \\_\\ |___| |____|   \\___/  |_| \\_|'
    ].join('\\n');
    const el = document.createElement('div');
    el.id = 'film-end';
    el.innerHTML =
      '<div class="kicker">FLIGHT SHOWCASE // HORIZON RUN</div>' +
      '<pre>' + logo + '</pre>' +
      '<div class="cn">地平线 <i>·</i> 零</div>' +
      '<div class="tag">NO PIXELS. <b>NO CEILING.</b> &nbsp;·&nbsp; 60.0 km/h → MACH ∞ &nbsp;·&nbsp; 五张全程序化扇区</div>' +
      '<div class="rule"></div>' +
      '<div class="repo">github.com<span>/</span>bilixxb<span>/</span>horizon-zero</div>' +
      '<div class="foot">DeepSeek V4.1 Flash &nbsp;·&nbsp; 1214 许愿式编程 &nbsp;·&nbsp; <b>一轮直出</b></div>';
    document.body.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
  });
  await sleep(950);
  rec = await startRec(page, '09-endcard');
  await sleep(6800);
  await rec.stop();
  await page.close();
}

await context.close();
await browser.close();
console.log('RECORDING DONE');
