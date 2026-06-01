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
      if (ct.includes('json') || ct.includes('text') || ct.includes('javascript')) {
        try {
          const buf = await resp.body();
          if (buf.length < 500000) body = buf.toString('utf8');
        } catch (e) {}
      }
      allResponses.push({ url, status: resp.status(), contentType: ct, body });
    } catch (e) {}
  });

  const page = await context.newPage();
  page.on('pageerror', e => console.log('PAGEERROR:', e.message));

  console.log('1. Loading page...');
  await page.goto('http://mokuu.cc/script/nanlvchepiao-421', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(2000);

  console.log('2. Clicking "不登录，直接玩"...');
  try {
    await page.locator('button:has-text("不登录")').first().click({ timeout: 5000 });
  } catch (e) {
    console.log('   "不登录" not found, trying close modal...');
    try { await page.locator('button:has-text("我知道了")').first().click({ timeout: 3000 }); } catch (e2) {}
  }
  await page.waitForTimeout(2000);
  await page.screenshot({ path: '/workspace/source/shot-2-after-login.png', fullPage: true });

  console.log('3. Clicking "开始阅读"...');
  try {
    await page.locator('button:has-text("开始阅读")').first().click({ timeout: 5000 });
    await page.waitForTimeout(6000);
  } catch (e) {
    console.log('   "开始阅读" failed:', e.message);
  }

  console.log('4. URL after click:', page.url());
  fs.writeFileSync('/workspace/source/rendered-game.html', await page.content());
  await page.screenshot({ path: '/workspace/source/shot-3-game.png', fullPage: true });

  // Check if there's a chat interface
  const gameData = await page.evaluate(() => ({
    title: document.title,
    url: location.href,
    bodyText: document.body.innerText.substring(0, 5000),
    hasTextarea: !!document.querySelector('textarea'),
    hasInput: !!document.querySelector('input[type="text"]'),
    textareas: Array.from(document.querySelectorAll('textarea')).map(t => ({ placeholder: t.placeholder, name: t.name })),
    inputs: Array.from(document.querySelectorAll('input')).map(i => ({ type: i.type, placeholder: i.placeholder, name: i.name })).slice(0, 10),
    buttons: Array.from(document.querySelectorAll('button')).map(b => (b.innerText || '').trim()).filter(t => t).slice(0, 30)
  }));
  fs.writeFileSync('/workspace/source/game-data.json', JSON.stringify(gameData, null, 2));
  console.log('GAME TEXT SNIPPET:');
  console.log(gameData.bodyText.substring(0, 2000));

  // Try sending a message in any textarea
  if (gameData.hasTextarea) {
    console.log('\n5. Trying to send a message...');
    try {
      await page.locator('textarea').first().fill('你好，我叫林墨');
      await page.waitForTimeout(500);
      // Find send button
      const sendBtn = page.locator('button:has-text("发送"), button[aria-label*="send"], button[type="submit"]').first();
      if (await sendBtn.isVisible({ timeout: 2000 })) {
        await sendBtn.click();
        await page.waitForTimeout(10000);
        fs.writeFileSync('/workspace/source/rendered-after-send.html', await page.content());
        await page.screenshot({ path: '/workspace/source/shot-4-after-send.png', fullPage: true });
        const after = await page.evaluate(() => document.body.innerText);
        fs.writeFileSync('/workspace/source/after-send.txt', after);
        console.log('AFTER SEND TEXT (last 3000 chars):');
        console.log(after.substring(after.length - 3000));
      }
    } catch (e) {
      console.log('   send failed:', e.message);
    }
  }

  fs.writeFileSync('/workspace/source/all-responses-game.json', JSON.stringify(allResponses, null, 2));
  await browser.close();
  console.log('\nDone.');
})();
