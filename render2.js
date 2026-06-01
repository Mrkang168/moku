const { chromium } = require('/tmp/node_modules/playwright');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });

  const allCalls = [];
  context.on('request', req => {
    allCalls.push({ method: req.method(), url: req.url() });
  });
  const allResponses = [];
  context.on('response', async resp => {
    try {
      const url = resp.url();
      const ct = resp.headers()['content-type'] || '';
      let body = null;
      if (ct.includes('json') || ct.includes('text')) {
        try { body = await resp.text(); } catch (e) {}
      }
      allResponses.push({ url, status: resp.status(), contentType: ct, body });
    } catch (e) {}
  });

  const page = await context.newPage();

  // Capture console messages
  page.on('console', msg => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      console.log('CONSOLE', msg.type(), msg.text().substring(0, 200));
    }
  });

  console.log('Loading page...');
  await page.goto('http://mokuu.cc/script/nanlvchepiao-421', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(3000);

  fs.writeFileSync('/workspace/source/rendered-1-landing.html', await page.content());
  await page.screenshot({ path: '/workspace/source/shot-1-landing.png', fullPage: true });

  // Get the full body text & DOM structure
  const landingData = await page.evaluate(() => {
    return {
      title: document.title,
      bodyText: document.body.innerText,
      buttons: Array.from(document.querySelectorAll('button, a[role="button"], a.button')).map(b => ({
        text: (b.innerText || '').trim().substring(0, 100),
        href: b.href || null,
        className: b.className
      })).filter(b => b.text).slice(0, 30),
      links: Array.from(document.querySelectorAll('a')).map(a => ({
        text: (a.innerText || '').trim().substring(0, 80),
        href: a.href
      })).filter(l => l.text).slice(0, 50),
      metaDesc: document.querySelector('meta[name="description"]')?.content
    };
  });

  fs.writeFileSync('/workspace/source/landing-data.json', JSON.stringify(landingData, null, 2));
  console.log('LANDING BUTTONS:');
  landingData.buttons.forEach((b, i) => console.log(`  [${i}] "${b.text}" -> ${b.href || '(no href)'}`));
  console.log('LANDING LINKS:');
  landingData.links.forEach((l, i) => console.log(`  [${i}] "${l.text}" -> ${l.href}`));

  // Try to find and click the "开始" button (the play/start button)
  console.log('\nLooking for start button...');
  const startSelectors = [
    'button:has-text("开始")',
    'a:has-text("开始")',
    'button:has-text("Start")',
    'a:has-text("立即开始")',
    'a:has-text("进入剧本")',
    'a[href*="/play/"]',
    'a[href*="/game/"]',
    'a[href*="/chat/"]',
  ];

  let clicked = false;
  for (const sel of startSelectors) {
    try {
      const loc = page.locator(sel).first();
      const visible = await loc.isVisible({ timeout: 1500 }).catch(() => false);
      if (visible) {
        const text = await loc.innerText();
        console.log(`  found: "${text}" (${sel})`);
        await loc.click();
        clicked = true;
        break;
      }
    } catch (e) {}
  }

  if (clicked) {
    await page.waitForTimeout(5000);
    console.log('After click URL:', page.url());
    fs.writeFileSync('/workspace/source/rendered-2-after-click.html', await page.content());
    await page.screenshot({ path: '/workspace/source/shot-2-after-click.png', fullPage: true });

    const afterData = await page.evaluate(() => ({
      title: document.title,
      bodyText: document.body.innerText.substring(0, 3000),
      buttons: Array.from(document.querySelectorAll('button, a[role="button"]')).map(b => ({
        text: (b.innerText || '').trim().substring(0, 100),
        href: b.href || null
      })).filter(b => b.text).slice(0, 30)
    }));
    fs.writeFileSync('/workspace/source/after-click-data.json', JSON.stringify(afterData, null, 2));
  } else {
    console.log('No start button found, capturing all clickable elements...');
    const clickables = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('button, a, [role="button"], [onclick]')).map(el => ({
        tag: el.tagName,
        text: (el.innerText || '').trim().substring(0, 100),
        href: el.href || null,
        className: el.className,
        dataAttrs: Object.fromEntries(Object.entries(el.dataset || {}))
      })).filter(x => x.text || x.href).slice(0, 60);
    });
    fs.writeFileSync('/workspace/source/clickables.json', JSON.stringify(clickables, null, 2));
  }

  fs.writeFileSync('/workspace/source/all-api-calls.json', JSON.stringify(allCalls, null, 2));
  fs.writeFileSync('/workspace/source/all-api-responses.json', JSON.stringify(allResponses, null, 2));

  await browser.close();
  console.log('Done.');
})();
