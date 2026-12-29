const { test, expect, HOST, dataConfig } = require('./fixtures');

// Text wrapped by the Blur style, which the page can observe directly.
const blurred = (page) => page.locator('veil-money');

test('blur style wraps and blurs each amount', async ({ page, store }) => {
  await store(dataConfig({ style: 'blur' }));
  await page.goto(`http://${HOST}/data.html`);

  await expect(blurred(page)).toHaveText(['$1,240.50']);
  await expect(blurred(page)).toHaveCSS('filter', 'blur(6px)');
});

test('blur stays blurred on hover unless hover reveal is on', async ({ page, store }) => {
  await store(dataConfig({ style: 'blur' }));
  await page.goto(`http://${HOST}/data.html`);
  await expect(blurred(page)).toHaveCSS('filter', 'blur(6px)');

  await blurred(page).hover();
  await page.waitForTimeout(400); // longer than the filter transition

  await expect(blurred(page)).toHaveCSS('filter', 'blur(6px)');
});

test('turning hover reveal on clears the blur on hover, without a reload', async ({ page, store }) => {
  await store(dataConfig({ style: 'blur' }));
  await page.goto(`http://${HOST}/data.html`);
  await expect(blurred(page)).toHaveCSS('filter', 'blur(6px)');

  await store(dataConfig({ style: 'blur', hoverReveal: true }));
  await expect(blurred(page)).toHaveCount(1); // the rescan rewraps the amount
  await blurred(page).hover();

  await expect(blurred(page)).toHaveCSS('filter', 'none');
});

// Text covered by the Mask and Hide styles, which use the CSS Highlight API.
const highlighted = (page) =>
  page.evaluate(() => [...(CSS.highlights.get('veil-money') ?? [])].map((r) => r.toString()));

test('mask style covers each selected type and leaves other text alone', async ({ page, store }) => {
  await store(dataConfig({ types: ['money', 'email'] }));
  await page.goto(`http://${HOST}/data.html`);

  await expect.poll(() => highlighted(page)).toEqual(['$1,240.50', 'jane@example.com']);
  await expect(blurred(page)).toHaveCount(0);
});

test('amounts added after the page loads are covered too', async ({ page, store }) => {
  await store(dataConfig());
  await page.goto(`http://${HOST}/data.html`);
  await expect.poll(() => highlighted(page)).toEqual(['$1,240.50']);

  await page.evaluate(() => {
    const p = document.createElement('p');
    p.textContent = 'Refund €99.00 sent';
    document.body.append(p);
  });

  await expect.poll(() => highlighted(page)).toEqual(['$1,240.50', '€99.00']);
});

test('turning the feature off uncovers the page without a reload', async ({ page, store }) => {
  await store(dataConfig({ style: 'blur' }));
  await page.goto(`http://${HOST}/data.html`);
  await expect(blurred(page)).toHaveCount(1);

  await store(dataConfig({ style: 'blur', enabled: false }));

  await expect(blurred(page)).toHaveCount(0);
  await expect(page.locator('#money')).toHaveText('Balance $1,240.50 due');
});

test('pausing Veil uncovers the data, and resuming covers it again', async ({ page, store }) => {
  await store(dataConfig());
  await page.goto(`http://${HOST}/data.html`);
  await expect.poll(() => highlighted(page)).toEqual(['$1,240.50']);

  await store({ paused: true });
  await expect.poll(() => highlighted(page)).toEqual([]);

  await store({ paused: false });
  await expect.poll(() => highlighted(page)).toEqual(['$1,240.50']);
});

test('API keys inside code elements are covered, but other types in code are not', async ({ page, store }) => {
  await store(dataConfig({ types: ['money', 'key'] }));
  await page.goto(`http://${HOST}/data.html`);

  await expect.poll(() => highlighted(page)).toEqual(['$1,240.50', 'sk_live_abc123def456']);
});

// The settings for all sites, as the popup stores them.
const allSites = (patch) => ({ 'money:*': { enabled: true, style: 'blur', types: ['money'], ...patch } });

test('the settings for all sites apply on a site that has none of its own', async ({ page, store }) => {
  await store(allSites());
  await page.goto(`http://${HOST}/data.html`);
  await expect(blurred(page)).toHaveText(['$1,240.50']);

  // A change to them reaches the open page.
  await store(allSites({ types: ['email'] }));
  await expect(blurred(page)).toHaveText(['jane@example.com']);
});

test("a site's own settings win over the settings for all sites", async ({ page, store }) => {
  await store({ ...allSites(), ...dataConfig({ style: 'blur', types: ['email'] }) });
  await page.goto(`http://${HOST}/data.html`);
  await expect(blurred(page)).toHaveText(['jane@example.com']);

  // A site that only turns hiding off keeps everything visible.
  await store({ [`money:${HOST}`]: { enabled: false } });
  await expect(blurred(page)).toHaveCount(0);

  // A site that only changes the types still follows the rest.
  await store({ [`money:${HOST}`]: { types: ['money', 'email'] } });
  await expect(blurred(page)).toHaveText(['$1,240.50', 'jane@example.com']);
});

test('keeping an element visible stores only that, so the site still follows the settings for all sites', async ({ page, store, worker }) => {
  await store(allSites({ types: ['money', 'email'] }));
  await page.goto(`http://${HOST}/data.html`);
  await expect(blurred(page)).toHaveCount(2);

  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true });
    await chrome.tabs.sendMessage(tab.id, { type: 'veil:pick' });
  });
  await page.locator('#money').click({ position: { x: 300, y: 5 } }); // past the text, on the paragraph
  await page.getByRole('button', { name: /Keep this visible/ }).click();

  await expect(blurred(page)).toHaveText(['jane@example.com']);
  const saved = await worker.evaluate((k) => chrome.storage.local.get(k), `money:${HOST}`);
  expect(saved[`money:${HOST}`]).toEqual({ excludes: ['#money'] });
});
