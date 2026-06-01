const { chromium } = require('/tmp/node_modules/playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });

  const apiCalls = [];
  context.on('request', req => {
    const url = req.url();
    if (url.includes('mokuu.cc') || url.includes('mokujb') || url.includes('/api/') || url.includes('firebase') || url.includes('cos.')) {
      apiCalls.push({ method: req.method(), url });
    }
  });

  const responses = [];
  context.on('response', resp => {
    const url = resp.url();
    if (url.includes('mokuu.cc') || url.includes('mokujb') || url.includes('/api/') || url.includes('firebase') || url.includes('cos.')) {
      responses.push({ url, status: resp.status(), contentType: resp.headers()['content-type'] });
    }
  });

  const page = await context.newPage();
  try {
    await page.goto('http://mokuu.cc/script/nanlvchepiao-421', { waitUntil: 'networkidle', timeout: 60000 });
  } catch (e) {
    console.error('goto error:', e.message);
  }

  await page.waitForTimeout(3000);

  const html = await page.content();
  fs.writeFileSync('/workspace/source/rendered.html', html);

  const title = await page.title();
  const bodyText = await page.evaluate(() => document.body.innerText);

  await page.screenshot({ path: '/workspace/source/screenshot-pc.png', fullPage: true });

  const scriptData = await page.evaluate(() => {
    const el = document.querySelector('script#__NEXT_DATA__');
    if (el) return JSON.parse(el.textContent);
    return null;
  });

  console.log('TITLE:', title);
  console.log('---API CALLS---');
  apiCalls.forEach(c => console.log(c.method, c.url));
  console.log('---RESPONSES---');
  responses.forEach(r => console.log(r.status, r.url, r.contentType));
  console.log('---NEXT_DATA present:', !!scriptData);
  if (scriptData) {
    fs.writeFileSync('/workspace/source/next-data.json', JSON.stringify(scriptData, null, 2));
  }

  // Look at the structure
  const structure = await page.evaluate(() => {
    const root = document.getElementById('__next');
    function describe(el, depth = 0, max = 4) {
      if (!el || depth > max) return '';
      let s = '  '.repeat(depth) + el.tagName;
      if (el.className && typeof el.className === 'string') s += ' .' + el.className.split(' ').slice(0, 3).join('.');
      if (el.id) s += ' #' + el.id;
      const text = (el.innerText || '').trim().substring(0, 50);
      if (text && el.children.length === 0) s += ' "' + text + '"';
      s += '\n';
      for (const c of el.children) s += describe(c, depth + 1, max);
      return s;
    }
    return describe(root, 0, 5);
  });
  fs.writeFileSync('/workspace/source/structure.txt', structure);

  // Try to click "开始" / "启动" button
  try {
    const candidates = ['开始', '启动', '开始游戏', '立即开始', '进入', 'Start', '开始体验'];
    for (const t of candidates) {
      const btn = page.locator(`button:has-text("${t}"), a:has-text("${t}")`).first();
      if (await btn.isVisible({ timeout: 1000 }).catch(() => false)) {
        console.log('---FOUND BUTTON:', t);
        await btn.click();
        await page.waitForTimeout(5000);
        fs.writeFileSync('/workspace/source/after-click.html', await page.content());
        console.log('---NEW URL:', page.url());
        await page.screenshot({ path: '/workspace/source/screenshot-after-click.png', fullPage: true });
        break;
      }
    }
  } catch (e) {
    console.log('---click failed:', e.message);
  }

  await browser.close();
})();
