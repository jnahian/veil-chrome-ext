// Builds the store listing mockups for the 1.2.0 features, in store/mockups/.
// Run with `node store/generate-mockups.js` after `npm run build` in site/,
// which provides the headline font. The panel and the popup in the images are
// the real extension, captured in Chromium and placed in a drawn frame.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const ROOT = path.resolve(__dirname, '../extension');
const OUT = path.join(__dirname, 'mockups');
const SITE = path.resolve(__dirname, '../site/dist');
const HOST = 'veil.test';
const SHOWN_HOST = 'app.ledgerly.example';

const dataUrl = (buf, type = 'image/png') => `data:${type};base64,${buf.toString('base64')}`;

// The site's Schibsted Grotesk file for Latin text.
function headlineFont() {
  const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
  const face = html.match(/@font-face\{font-family:"Schibsted Grotesk[^}]*url\("([^"]+)"\)[^}]*U\+0000-00FF[^}]*\}/);
  if (!face) throw new Error('Run `npm run build` in site/ first: the headline font comes from site/dist.');
  return dataUrl(fs.readFileSync(path.join(SITE, face[1])), 'font/woff2');
}

// A small made-up app, so the captures show a page that looks like a product.
const APP_CSS = `
  body { margin: 0; font: 15px/1.4 -apple-system, system-ui, sans-serif; color: #1E2340; background: #fff; }
  main { padding: 28px 36px; }
  h1 { margin: 0; font-size: 22px; }
  .top { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 20px; }
  .top span { color: #6A7190; font-size: 14px; }
  table { width: calc(100% + 28px); margin: 0 -14px; border-collapse: collapse; }
  th { text-align: left; font-size: 12px; font-weight: 500; color: #6A7190; text-transform: uppercase; letter-spacing: .04em; padding: 0 14px 10px; border-bottom: 1px solid #DDE1EA; }
  td { padding: 12px 14px; border-bottom: 1px solid #ECEFF4; }
  .card { background: #F6F7FB; border: 1px solid #DDE1EA; border-radius: 14px; padding: 18px 20px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .label { color: #6A7190; font-size: 13px; }
  .value { font-size: 17px; font-weight: 600; margin-top: 2px; }
  .value span { display: inline-block; }
`;
const CUSTOMERS = [
  ['Harbor Supply Co.', 'accounts@harborsupply.example', 'Business', '$1,240.00'],
  ['Mira Okafor', 'mira.okafor@mailbox.example', 'Starter', '$389.50'],
  ['Northgate Studio', 'billing@northgate.example', 'Business', '$2,760.00'],
  ['Tom Reyes', 'tom.reyes@inbox.example', 'Starter', '$94.99'],
];
const LIST_PAGE = `<!doctype html><meta charset="utf-8"><style>${APP_CSS}</style><main>
  <div class="top"><h1>Customers</h1><span>4 of 128</span></div>
  <table><thead><tr><th>Customer</th><th>Email</th><th>Plan</th><th>Balance</th></tr></thead>
  <tbody id="rows">${CUSTOMERS.map((c) => `<tr>${c.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>
</main>`;
const DETAIL_PAGE = `<!doctype html><meta charset="utf-8"><style>${APP_CSS}</style><main>
  <div class="top"><h1>Mira Okafor</h1><span>Customer 1042</span></div>
  <div class="grid">
    <div class="card"><div class="label">Email</div><div class="value"><span id="email">mira.okafor@mailbox.example</span></div></div>
    <div class="card"><div class="label">Phone</div><div class="value">(555) 201-7788</div></div>
    <div class="card"><div class="label">Plan</div><div class="value">Starter</div></div>
    <div class="card"><div class="label">Balance</div><div class="value">$389.50</div></div>
  </div>
</main>`;

// popup.html with a stand-in chrome API, so the real popup renders sample data.
function popupHtml(state, health) {
  const stub = `<script>
    const store = ${JSON.stringify(state)};
    const chrome = {
      tabs: { query: async () => [{ id: 1, url: 'https://${SHOWN_HOST}/payouts' }], sendMessage: async () => true },
      scripting: { executeScript: async () => {} },
      runtime: { sendMessage: async () => (${JSON.stringify(health || null)}) },
      commands: { getAll: async () => [
        { name: 'start-picker', shortcut: 'Alt+Shift+V' }, { name: 'toggle-money-reveal', shortcut: 'Alt+Shift+M' },
      ] },
      storage: {
        local: {
          get: async (k) => Object.fromEntries([].concat(k).filter((x) => x in store).map((x) => [x, store[x]])),
          set: async () => {}, remove: async () => {},
        },
        onChanged: { addListener() {} },
      },
    };
  </script>`;
  return fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8').replace('<link', `${stub}\n  <link`);
}

const NAVY = '#1E2340';
const TEAL = '#0F766E';

function baseCss(font) {
  return `
    @font-face { font-family: Headline; src: url(${font}) format('woff2'); font-weight: 400 800; }
    * { box-sizing: border-box; }
    body { margin: 0; width: 1280px; height: 800px; overflow: hidden; font-family: -apple-system, system-ui, sans-serif; }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 18px; }
    .brand img { width: 34px; height: 34px; }
    h1 { font-family: Headline, sans-serif; font-weight: 800; letter-spacing: -.035em; margin: 0; }
  `;
}

// Headline over a browser window that shows a capture of the page.
function browserHtml({ font, icon, title, sub, address, shot }) {
  return `<style>${baseCss(font)}
    body { background: ${NAVY}; color: #fff; text-align: center; }
    .brand { justify-content: center; margin-top: 52px; }
    h1 { font-size: 54px; margin-top: 12px; }
    p { margin: 14px 0 0; font-size: 19px; color: #C9CFDC; }
    .win { position: absolute; left: 120px; top: 230px; width: 1040px; border-radius: 14px 14px 0 0; overflow: hidden;
      background: #fff; box-shadow: 0 24px 60px rgba(0,0,0,.35); text-align: left; }
    .bar { height: 44px; background: #E8EBF1; display: flex; align-items: center; gap: 8px; padding: 0 16px; }
    .dot { width: 12px; height: 12px; border-radius: 50%; background: #C9CFDC; }
    .url { flex: 1; margin: 0 8px 0 14px; height: 28px; border-radius: 8px; background: #fff; color: #6A7190; font-size: 13px;
      display: flex; align-items: center; padding: 0 12px; }
    .bar img { width: 22px; height: 22px; }
    .win > img { display: block; width: 1040px; }
  </style>
  <div class="brand"><img src="${icon}">Veil</div>
  <h1>${title}</h1>
  <p>${sub}</p>
  <div class="win">
    <div class="bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="url">${address}</span><img src="${icon}"></div>
    <img src="${shot}">
  </div>`;
}

// Text on the left, the popup on a teal block on the right.
function popupSideHtml({ font, icon, title, sub, chips, shot, badge }) {
  return `<style>${baseCss(font)}
    body { background: #EEF1F6; color: ${NAVY}; }
    .text { position: absolute; left: 96px; top: 50%; transform: translateY(-50%); width: 510px; }
    h1 { font-size: 58px; line-height: 1.05; margin-top: 22px; }
    p { margin: 22px 0 0; font-size: 20px; line-height: 1.45; color: #4A5170; }
    .chips { display: flex; gap: 10px; margin-top: 22px; flex-wrap: wrap; }
    .chips span { background: #fff; border: 1px solid #C9CFDC; border-radius: 999px; padding: 8px 14px; font-size: 14px; font-weight: 600; }
    .block { position: absolute; left: 696px; top: 60px; right: 0; bottom: 60px; background: ${TEAL}; border-radius: 28px 0 0 28px; }
    .pop { position: absolute; left: 778px; top: 50%; transform: translateY(-50%); width: 420px; border-radius: 18px;
      box-shadow: 0 24px 50px rgba(0,0,0,.28); display: block; }
    .tool { position: absolute; left: 778px; top: 92px; display: flex; align-items: center; gap: 10px; color: #fff; font-size: 15px; font-weight: 600; }
    .tool .ic { position: relative; width: 44px; height: 44px; border-radius: 12px; background: #fff; display: grid; place-items: center; }
    .tool .ic img { width: 28px; height: 28px; }
    .tool .ic b { position: absolute; right: -6px; bottom: -6px; min-width: 20px; height: 20px; border-radius: 6px; background: #C23A4B;
      color: #fff; font-size: 13px; display: grid; place-items: center; }
  </style>
  <div class="text">
    <div class="brand"><img src="${icon}">Veil</div>
    <h1>${title}</h1>
    <p>${sub}</p>
    <div class="chips">${chips.map((c) => `<span>${c}</span>`).join('')}</div>
  </div>
  <div class="block"></div>
  ${badge ? `<div class="tool"><span class="ic"><img src="${icon}"><b>!</b></span>${badge}</div>` : ''}
  <img class="pop" src="${shot}" ${badge ? 'style="top: 56%"' : ''}>`;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const font = headlineFont();
  const icon = dataUrl(fs.readFileSync(path.join(ROOT, 'icons/icon128.png')));

  // Captures at twice the size, so they stay sharp when placed in the frame.
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    viewport: { width: 1040, height: 526 },
    deviceScaleFactor: 2,
    args: [`--disable-extensions-except=${ROOT}`, `--load-extension=${ROOT}`],
  });
  let popup = { state: {}, health: null };
  await context.route(`http://${HOST}/**`, (route) => {
    const name = new URL(route.request().url()).pathname;
    if (name === '/popup.html') return route.fulfill({ contentType: 'text/html', body: popupHtml(popup.state, popup.health) });
    if (name === '/popup.css' || name === '/popup.js' || name.startsWith('/icons/')) return route.fulfill({ path: path.join(ROOT, name) });
    return route.fulfill({ contentType: 'text/html', body: name === '/customers' ? LIST_PAGE : DETAIL_PAGE });
  });
  const [worker] = context.serviceWorkers().length ? context.serviceWorkers() : [await context.waitForEvent('serviceworker')];
  const page = context.pages()[0];
  const startPicker = () => worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true });
    await chrome.tabs.sendMessage(tab.id, { type: 'veil:pick' });
  });

  // 6. Similar pages: the panel on a customer page, with the suggested pattern.
  await page.goto(`http://${HOST}/customers/1042`);
  await startPicker();
  await page.locator('#email').click();
  await page.getByRole('button', { name: 'Similar pages' }).click();
  await page.getByRole('button', { name: 'Blur' }).click();
  await page.mouse.move(900, 500);
  const similar = await page.screenshot();
  await page.keyboard.press('Escape');

  // 7. All elements like this: the email column outlined, with the toggle on.
  await worker.evaluate(() => chrome.storage.local.set({ defaultScope: 'page' }));
  await page.goto(`http://${HOST}/customers`);
  await startPicker();
  await page.locator('#rows td:nth-child(2)').last().click();
  await page.getByRole('button', { name: /elements like this/ }).click();
  await page.mouse.move(980, 500);
  const group = await page.screenshot();
  await page.keyboard.press('Escape');

  // The popup, cut at the bottom of the given element.
  const popupPage = await context.newPage();
  await popupPage.setViewportSize({ width: 372, height: 900 });
  async function popupShot(state, health, { until, prepare } = {}) {
    popup = { state, health };
    await popupPage.goto(`http://${HOST}/popup.html`);
    await popupPage.waitForTimeout(400);
    if (prepare) await prepare();
    const box = await popupPage.locator(until || 'body').boundingBox();
    return popupPage.screenshot({ clip: { x: 0, y: 0, width: 372, height: Math.ceil(box.y + box.height + 6) } });
  }
  const rule = (id, action, label, extra) => ({
    id, action, selector: `#${id}`, tag: 'div', fingerprint: '', label, scope: 'page',
    page: `https://${SHOWN_HOST}/payouts`, enabled: true, createdAt: 1, ...extra,
  });
  const rules = [
    rule('a', 'blur', 'img.avatar', { blur: 8 }),
    rule('b', 'hide', 'div.payout-banner', { hideMode: 'keep' }),
    rule('c', 'text', 'h1.account-name', { text: 'Demo account', scope: 'site' }),
  ];

  // 8. A rule that found nothing, with Pick again.
  const broken = await popupShot({ [`rules:${SHOWN_HOST}`]: rules }, { n: 3, found: ['a', 'c'] }, { until: '#lists' });

  // 9. The settings for all sites.
  const allSites = await popupShot(
    { 'money:*': { enabled: true, style: 'mask', types: ['money', 'email', 'phone', 'card', 'key'] } }, null,
    { until: '.seg:not(.scope)', prepare: () => popupPage.click('[data-for="all"]') },
  );
  await context.close();

  const browser = await chromium.launch();
  const composer = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const write = async (name, html) => {
    await composer.setContent(html);
    await composer.evaluate(() => document.fonts.ready);
    await composer.screenshot({ path: path.join(OUT, `${name}.png`) });
    console.log(`Wrote store/mockups/${name}.png`);
  };

  await write('6-similar-pages', browserHtml({
    font, icon, shot: dataUrl(similar), address: `${SHOWN_HOST}/customers/1042`,
    title: 'One rule for every page like it.',
    sub: 'Blur an email on one customer page. The same rule covers every customer page.',
  }));
  await write('7-all-like-this', browserHtml({
    font, icon, shot: dataUrl(group), address: `${SHOWN_HOST}/customers`,
    title: 'Pick one. Cover them all.',
    sub: 'One click turns a single cell into a rule for the whole column, new rows included.',
  }));
  await write('8-broken-rule', popupSideHtml({
    font, icon, shot: dataUrl(broken), badge: 'A rule found nothing on this page',
    title: 'Know when a rule breaks.',
    sub: 'When a site changes and a rule finds nothing, Veil warns you before you share your screen.',
    chips: ['Warning on the toolbar icon', 'Pick again to fix it'],
  }));
  await write('9-all-sites', popupSideHtml({
    font, icon, shot: dataUrl(allSites),
    title: 'One setup for every site.',
    sub: 'Choose All sites and the same data is hidden everywhere. Any site can still turn it off or use its own settings.',
    chips: ['Set it once', 'Per-site overrides'],
  }));
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
