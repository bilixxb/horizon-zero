/* Builds the 1280×720 Bilibili cover from a real supersonic in-game frame. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const img = fs.readFileSync(path.join(ROOT, 'shots', 'hero-2.jpg')).toString('base64');
const font = (name) => 'data:font/woff2;base64,' + fs.readFileSync(path.join(ROOT, 'assets', 'fonts', name)).toString('base64');
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
@font-face{font-family:'Barlow Condensed';src:url(${font('barlow-condensed-800.woff2')}) format('woff2');font-weight:800}
@font-face{font-family:'Barlow Condensed';src:url(${font('barlow-condensed-700.woff2')}) format('woff2');font-weight:700}
@font-face{font-family:'JetBrains Mono';src:url(${font('jetbrains-mono-700.woff2')}) format('woff2');font-weight:700}
@font-face{font-family:'JetBrains Mono';src:url(${font('jetbrains-mono-800.woff2')}) format('woff2');font-weight:800}
*{box-sizing:border-box}html,body{margin:0;width:1280px;height:720px;overflow:hidden;background:#02060b;color:#f2ecdd;font-family:"Microsoft YaHei UI","Microsoft YaHei",sans-serif}
.bg{position:absolute;inset:0;background:url(data:image/jpeg;base64,${img}) center/cover no-repeat}
.veil{position:absolute;inset:0;background:
 linear-gradient(90deg,rgba(2,6,11,.985) 0%,rgba(2,6,11,.965) 31%,rgba(2,6,11,.80) 45%,rgba(2,6,11,.28) 62%,rgba(2,6,11,.02) 82%),
 linear-gradient(0deg,rgba(2,6,11,.86) 0%,rgba(2,6,11,.18) 18%,rgba(2,6,11,0) 34%,rgba(2,6,11,0) 90%,rgba(2,6,11,.55) 100%)}
.grain{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.12) 0 1px,transparent 1px 3px);mix-blend-mode:multiply;opacity:.55}
.top{position:absolute;left:0;right:0;top:0;padding:22px 56px 18px;display:flex;align-items:center;gap:12px;font:700 12px/1 'JetBrains Mono',monospace;letter-spacing:.13em;text-transform:uppercase;color:#b4bdba;background:linear-gradient(180deg,rgba(2,6,11,.985) 0%,rgba(2,6,11,.94) 72%,rgba(2,6,11,0) 100%)}
.mark{display:inline-flex;height:30px;align-items:center;padding:0 10px;background:#ff934d;color:#061018;font-weight:800;font-size:13px;letter-spacing:.03em;clip-path:polygon(0 0,100% 0,100% 72%,calc(100% - 6px) 100%,0 100%)}
.top b{color:#f2ecdd;letter-spacing:.14em}.top i{font-style:normal;color:#ff934d}
.top .right{margin-left:auto;color:#f0c39d;letter-spacing:.11em}
.hero{position:absolute;left:56px;top:174px;width:610px}
.kicker{display:flex;align-items:center;gap:12px;font:700 12px/1 'JetBrains Mono',monospace;letter-spacing:.18em;color:#ff934d;margin-bottom:10px}
.kicker:before{content:"";width:28px;height:2px;background:#ff934d}
h1{margin:0;font:800 154px/.79 'Barlow Condensed',Impact,sans-serif;letter-spacing:.004em;text-transform:uppercase;color:#f2ecdd;text-shadow:0 10px 44px rgba(0,0,0,.5)}
h1 span{display:block;color:#ff934d;font-size:174px;line-height:.8;letter-spacing:.02em;text-shadow:0 0 44px rgba(255,147,77,.28)}
.sub{display:flex;align-items:baseline;gap:14px;margin-top:15px}
.sub .cn{font:700 24px/1.1 "Microsoft YaHei UI","Microsoft YaHei",sans-serif;letter-spacing:.34em;color:#f2ecdd}
.sub .en{font:700 11px/1 'JetBrains Mono',monospace;letter-spacing:.15em;color:#ffbe89}
.tag{margin-top:16px;font:700 23px/1.45 "Microsoft YaHei UI","Microsoft YaHei",sans-serif;letter-spacing:.035em;color:#e7e1d5;text-shadow:0 3px 16px rgba(0,0,0,.7)}
.tag b{font:800 28px/1 'JetBrains Mono',monospace;color:#ffd08e;letter-spacing:.005em}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:22px}
.chip{font:700 12px/1 "Microsoft YaHei UI","Microsoft YaHei",sans-serif;letter-spacing:.05em;color:#f2ecdd;border:1px solid rgba(242,236,221,.28);background:rgba(4,12,18,.7);padding:8px 11px;clip-path:polygon(0 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%)}
.chip.o{color:#071018;background:#ff934d;border-color:#ff934d;font-weight:800}
.chip.c{color:#8debe4;border-color:rgba(141,235,228,.36)}
.foot{position:absolute;left:56px;bottom:28px;display:flex;align-items:center;gap:14px;font:700 12px/1 'JetBrains Mono',monospace;letter-spacing:.08em;color:#d5dbd4;text-shadow:0 2px 10px #000}
.foot .bar{width:1px;height:15px;background:#ff934d}.foot span{color:#ffbe89}
.seal{display:none}
.seal b{color:#ffb36e;font-size:13px;letter-spacing:.08em}.seal i{font-style:normal;color:#7c939a}
</style></head><body>
<div class="bg"></div><div class="veil"></div><div class="grain"></div>
<div class="top"><span class="mark">H//Z</span><span><b>HORIZON ZERO</b></span><span>/</span><span>ASCII FLIGHT SHOWCASE</span><span>/</span><span>60 SEC</span><span class="right">DEEPSEEK V4.1 FLASH <i>//</i> 1214 许愿式编程 <i>//</i> 一轮直出</span></div>
<div class="hero">
  <div class="kicker">NO PIXELS. NO CEILING. <span style="color:#8a999f">/ HZN-7 HYPERSONIC</span></div>
  <h1>HORIZON<span>ZERO</span></h1>
  <div class="sub"><span class="cn">地平线 <i style="font-style:normal;color:#ff934d">·</i> 零</span><span class="en">THE ALL-ASCII FLIGHT SIM</span></div>
  <div class="tag">从 <b>60 km/h</b> 起步，按住 <b>F</b> 一路飙到超音速。</div>
  <div class="chips"><span class="chip o">全画面 100% ASCII</span><span class="chip">五张程序化地图</span><span class="chip c">速度无上限 · MACH ∞</span><span class="chip">零素材 · 单 HTML</span></div>
</div>
<div class="seal"><b>6F / 05</b><span>&gt;&gt; SUPERSONIC &lt;&lt;</span><span>MACH 1.000</span><i>HOLD F // NO SPEED LIMIT</i></div>
<div class="foot"><span>github.com/bilixxb/horizon-zero</span><span class="bar"></span><span>OPEN SOURCE // MIT</span></div>
</body></html>`;
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--hide-scrollbars', '--force-device-scale-factor=1'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(800);
const out = path.join(ROOT, 'docs', 'video');
await page.screenshot({ path: path.join(out, 'cover.png') });
await page.screenshot({ path: path.join(out, 'cover.jpg'), type: 'jpeg', quality: 94 });
fs.copyFileSync(path.join(out, 'cover.jpg'), path.join(ROOT, 'cover.jpg'));
console.log('Cover written');
await browser.close();
