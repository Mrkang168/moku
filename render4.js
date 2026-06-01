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
          if (buf.length < 1000000) body = buf.toString('utf8');
        } catch (e) {}
      }
      allResponses.push({ url, status: resp.status(), contentType: ct, body });
    } catch (e) {}
  });

  const page = await context.newPage();
  page.on('pageerror', e => console.log('PAGEERROR:', e.message));

  console.log('1. Loading page...');
  await page.goto('http://mokuu.cc/script/nanlvchepiao-421', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(3000);

  // Inspect all visible buttons
  const buttonsList = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('button')).map(b => {
      const rect = b.getBoundingClientRect();
      return {
        text: (b.innerText || '').trim(),
        visible: rect.width > 0 && rect.height > 0,
        x: rect.x, y: rect.y, w: rect.width, h: rect.height,
        disabled: b.disabled,
        className: b.className.substring(0, 80)
      };
    }).filter(b => b.text);
  });
  console.log('All buttons on page:');
  buttonsList.forEach((b, i) => console.log(`  [${i}] visible=${b.visible} disabled=${b.disabled} pos=(${b.x},${b.y}) "${b.text}"`));

  // Find and click "不登录，直接玩"
  console.log('\n2. Clicking "不登录，直接玩"...');
  const skipLogin = page.locator('button:has-text("不登录")');
  const count = await skipLogin.count();
  console.log('   count of "不登录" buttons:', count);
  for (let i = 0; i < count; i++) {
    const b = skipLogin.nth(i);
    const visible = await b.isVisible().catch(() => false);
    if (visible) {
      console.log('   clicking index', i);
      await b.click({ force: true });
      break;
    }
  }
  await page.waitForTimeout(3000);
  await page.screenshot({ path: '/workspace/source/shot-after-skiplogin.png', fullPage: true });

  // Now click 开始阅读
  console.log('\n3. Clicking "开始阅读"...');
  const startBtns = page.locator('button:has-text("开始阅读")');
  const startCount = await startBtns.count();
  console.log('   count:', startCount);
  for (let i = 0; i < startCount; i++) {
    const b = startBtns.nth(i);
    const visible = await b.isVisible().catch(() => false);
    if (visible) {
      console.log('   clicking index', i);
      await b.click({ force: true });
      break;
    }
  }
  await page.waitForTimeout(8000);

  console.log('\n4. URL:', page.url());
  fs.writeFileSync('/workspace/source/rendered-game.html', await page.content());
  await page.screenshot({ path: '/workspace/source/shot-game.png', fullPage: true });

  const gameData = await page.evaluate(() => ({
    title: document.title,
    url: location.href,
    bodyText: document.body.innerText,
    textareas: Array.from(document.querySelectorAll('textarea')).map(t => ({ placeholder: t.placeholder, name: t.name, value: t.value })),
    buttons: Array.from(document.querySelectorAll('button')).map(b => (b.innerText || '').trim()).filter(t => t).slice(0, 30)
  }));
  fs.writeFileSync('/workspace/source/game-data.json', JSON.stringify(gameData, null, 2));
  console.log('\nGAME BODY TEXT (first 4000):');
  console.log(gameData.bodyText.substring(0, 4000));

  // Save all API responses
  fs.writeFileSync('/workspace/source/api-responses-game.json', JSON.stringify(allResponses, null, 2));
  console.log('\nTotal API responses captured:', allResponses.length);

  await browser.close();
})();
