import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = path.join(ROOT, 'shots');
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--hide-scrollbars', '--force-device-scale-factor=1'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', m => { if (m.type() === 'error') logs.push(m.text()); });
page.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
await page.goto('http://127.0.0.1:4173/src/index.html');
await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
await page.waitForTimeout(1200);
for (let i = 1; i <= 5; i++) {
  if (i > 1) { await page.keyboard.press('Digit' + i); await page.waitForTimeout(500); }
  await page.waitForTimeout(1400);
  const st = await page.evaluate(() => window.HorizonZero.getState());
  console.log('TITLE', i, st.scenario, 'fps', st.fps, 'chunks', st.chunks);
  await page.screenshot({ path: path.join(shots, 'map-' + st.scenario + '-title.png') });
}
await page.keyboard.press('Digit1');
await page.keyboard.press('Enter');
await page.waitForTimeout(1200);
for (let i = 1; i <= 5; i++) {
  if (i > 1) { await page.keyboard.press('Digit' + i); await page.waitForTimeout(800); }
  await page.waitForTimeout(500);
  const st = await page.evaluate(() => window.HorizonZero.getState());
  console.log('PLAY', i, st.scenario, 'fps', st.fps, 'frameMs', st.frameMs, 'crashed', st.crashed, 'gate', st.gate);
  await page.screenshot({ path: path.join(shots, 'map-' + st.scenario + '-play.png') });
}
console.log('LOGS', JSON.stringify(logs));
await browser.close();
