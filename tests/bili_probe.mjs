/* Bilibili upload readiness probe. Never attempts to guess credentials or
 * bypass login/CAPTCHA: if the existing profile is not signed in, it stops. */
import { chromium } from 'playwright-core';
const PROFILE = process.env.BILI_PROFILE || 'C:/Users/Administrtor/AppData/Local/Temp/hzn-bili-profile';
const ctx = await chromium.launchPersistentContext(PROFILE, {
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true, viewport: { width: 1440, height: 900 }, locale: 'zh-CN',
  args: ['--no-first-run', '--no-default-browser-check', '--disable-features=Translate', '--hide-scrollbars']
});
const page = ctx.pages()[0] || await ctx.newPage();
for (const url of ['https://member.bilibili.com/platform/upload/video/frame', 'https://www.bilibili.com/']) {
  const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(e => ({ err: e.message }));
  await page.waitForTimeout(3500);
  const info = await page.evaluate(() => ({
    url: location.href, title: document.title,
    loginEntry: !!document.querySelector('.header-login-entry, .login-btn, [class*="login"]'),
    uploadInput: !!document.querySelector('input[type=file], .upload-btn, [class*="upload"]'),
    bodyText: document.body.innerText.slice(0, 360).replace(/\s+/g, ' ')
  }));
  console.log(url, '\n ', JSON.stringify(info));
  if (url.includes('member.bilibili.com')) {
    await page.screenshot({ path: 'shots/bili-upload-gate.png' });
    const cookies = await ctx.cookies('https://www.bilibili.com');
    console.log('  session cookies:', cookies.filter(c => /SESSDATA|DedeUserID|bili_jct|sid/i.test(c.name)).map(c => c.name));
  }
}
await ctx.close();
