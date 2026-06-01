const { chromium } = require('/tmp/node_modules/playwright');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });

  const allResponses = [];
  context.on('response', async resp => {
    try {
      const url = resp.url();
      const ct = resp.headers()['content-type'] || '';
      let body = null;
      if (ct.includes('json') && url.includes('mokuu.cc/api')) {
        try {
          const buf = await resp.body();
          if (buf.length < 2000000) body = buf.toString('utf8');
        } catch (e) {}
      }
      allResponses.push({ url, status: resp.status(), contentType: ct, body });
    } catch (e) {}
  });

  const page = await context.newPage();
  page.on('pageerror', e => console.log('PAGEERROR:', e.message));

  console.log('1. Loading page...');
  await page.goto('http://mokuu.cc/script/nanlvchepiao-421', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(2500);

  // Helper to find visible button by text
  async function clickVisibleText(text, force = false) {
    const locs = page.locator(`button:has-text("${text}"), a:has-text("${text}")`);
    const c = await locs.count();
    for (let i = 0; i < c; i++) {
      const b = locs.nth(i);
      if (await b.isVisible().catch(() => false)) {
        console.log(`  -> click "${text}" (idx ${i})`);
        await b.click({ force });
        return true;
      }
    }
    return false;
  }

  // 1. Close the welcome popup ("我知道了")
  console.log('2. Closing welcome popup...');
  await clickVisibleText('我知道了');
  await page.waitForTimeout(1500);

  // 2. Skip login modal ("不登录，直接玩")
  console.log('3. Skip login...');
  await clickVisibleText('不登录', true);
  await page.waitForTimeout(2000);

  // 3. Close any new popup
  console.log('4. Close any popup...');
  await clickVisibleText('我知道了');
  await page.waitForTimeout(1500);

  // 4. Click 开始阅读
  console.log('5. Click 开始阅读...');
  await clickVisibleText('开始阅读', true);
  await page.waitForTimeout(8000);

  console.log('6. URL:', page.url());
  fs.writeFileSync('/workspace/source/rendered-game.html', await page.content());
  await page.screenshot({ path: '/workspace/source/shot-game.png', fullPage: true });

  const gameData = await page.evaluate(() => ({
    title: document.title,
    url: location.href,
    bodyText: document.body.innerText,
    textareas: Array.from(document.querySelectorAll('textarea')).map(t => ({ placeholder: t.placeholder, name: t.name, value: t.value })),
    inputs: Array.from(document.querySelectorAll('input')).map(i => ({ type: i.type, placeholder: i.placeholder, name: i.name, value: i.value })).slice(0, 10),
    buttons: Array.from(document.querySelectorAll('button')).map(b => (b.innerText || '').trim()).filter(t => t).slice(0, 50)
  }));
  fs.writeFileSync('/workspace/source/game-data.json', JSON.stringify(gameData, null, 2));
  console.log('GAME BODY TEXT (first 6000):');
  console.log(gameData.bodyText.substring(0, 6000));

  // Save all API responses
  const apiOnly = allResponses.filter(r => r.url.includes('/api/'));
  fs.writeFileSync('/workspace/source/api-responses-game.json', JSON.stringify(apiOnly, null, 2));
  console.log('\nTotal API responses captured:', apiOnly.length);
  apiOnly.forEach((r, i) => console.log(`  [${i}] ${r.status} ${r.url}`));

  await browser.close();
})();
