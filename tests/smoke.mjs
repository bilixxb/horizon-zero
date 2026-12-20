import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = path.join(ROOT, 'shots');
fs.mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--hide-scrollbars', '--force-device-scale-factor=1']
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', m => logs.push('[' + m.type() + '] ' + m.text()));
page.on('pageerror', e => logs.push('[pageerror] ' + e.stack || e.message));
page.on('requestfailed', r => logs.push('[requestfailed] ' + r.url() + ' ' + r.failure()?.errorText));
await page.goto('http://127.0.0.1:4173/src/index.html', { waitUntil: 'load' });
await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'), null, { timeout: 30000 }).catch(e => logs.push('READY TIMEOUT ' + e.message));
await page.waitForTimeout(1800);
console.log('STATE title:', await page.evaluate(() => window.HorizonZero?.getState?.()));
await page.screenshot({ path: path.join(shots, 'title-city.png') });
await page.keyboard.press('Enter');
await page.waitForTimeout(800);
console.log('STATE start:', await page.evaluate(() => window.HorizonZero.getState()));
await page.screenshot({ path: path.join(shots, 'play-city-start.png') });
await page.keyboard.down('KeyF');
await page.waitForTimeout(1500);
console.log('STATE f-1.5s:', await page.evaluate(() => window.HorizonZero.getState()));
await page.screenshot({ path: path.join(shots, 'play-city-thrust.png') });
await page.keyboard.up('KeyF');
await page.waitForTimeout(300);
console.log('LOGS', JSON.stringify(logs, null, 2));
await browser.close();
