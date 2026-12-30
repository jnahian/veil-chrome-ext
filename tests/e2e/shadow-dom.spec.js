const { test, expect, HOST, dataConfig } = require('./fixtures');

const PAGE = `http://${HOST}/shadow.html`;

// A saved rule as the picker creates it. hosts names each shadow host on the way to the element.
const rule = (patch) => ({
  id: patch.selector.replace(/\W/g, ''), tag: 'div', fingerprint: '', label: patch.selector,
  scope: 'site', page: PAGE, enabled: true, createdAt: 1, ...patch,
});
const saveRules = (store, list) => store({ [`rules:${HOST}`]: list });

// Sends a message to the active tab, as the toolbar shortcut does.
const sendToTab = (worker, msg) => worker.evaluate(async (m) => {
  const [tab] = await chrome.tabs.query({ active: true });
  await chrome.tabs.sendMessage(tab.id, m);
}, msg);

// Text covered by the Mask and Hide styles, which use the CSS Highlight API.
const highlighted = (page) =>
  page.evaluate(() => [...(CSS.highlights.get('veil-money') ?? [])].map((r) => r.toString()).sort());

test('sensitive data inside open shadow roots is covered, also in a nested root', async ({ page, store }) => {
  await store(dataConfig({ types: ['money', 'email'] }));
  await page.goto(PAGE);

  await expect.poll(() => highlighted(page)).toEqual(['$1,240.50', '$9.00', 'jane@example.com']);
  await expect(page.locator('#field')).toHaveCSS('-webkit-text-security', 'disc');
});

test('blur and fake styles work inside a shadow root, and turning them off restores the text', async ({ page, store }) => {
  await store(dataConfig({ style: 'blur' }));
  await page.goto(PAGE);
  await expect(page.locator('#balance veil-money')).toHaveCSS('filter', 'blur(6px)');

  await store(dataConfig({ style: 'fake' }));
  await expect(page.locator('#balance')).toHaveText(/^Balance \$\d,\d{3}\.\d\d due$/);
  await expect(page.locator('#balance')).not.toHaveText(/1,240\.50/);

  await store(dataConfig({ enabled: false }));
  await expect(page.locator('#balance')).toHaveText('Balance $1,240.50 due');
  await expect(page.locator('#card veil-money')).toHaveCount(0);
});

test('data added to a shadow root after the page loads is covered', async ({ page, store }) => {
  await store(dataConfig());
  await page.goto(PAGE);
  await expect.poll(() => highlighted(page)).toContain('$1,240.50');

  await page.locator('#card').evaluate((card) => {
    const p = document.createElement('p');
    p.textContent = 'Refund €99.00 sent';
    card.shadowRoot.append(p);
  });

  await expect.poll(() => highlighted(page)).toContain('€99.00');
});

test('a component that is defined after the page loads is covered', async ({ page, store }) => {
  await store(dataConfig());
  await page.goto(PAGE);
  await expect.poll(() => highlighted(page)).toContain('$1,240.50');

  await page.evaluate(() => window.defineLate());

  await expect.poll(() => highlighted(page)).toContain('$42.00');
});

test('a closed shadow root is left alone', async ({ page, store }) => {
  await store(dataConfig());
  await page.goto(PAGE);
  await expect.poll(() => highlighted(page)).toContain('$1,240.50');

  expect(await highlighted(page)).not.toContain('$5.00');
});

test('saved rules apply inside a shadow root and inside a nested one', async ({ page, store }) => {
  await saveRules(store, [
    rule({ action: 'blur', selector: '#avatar', hosts: ['#card'], blur: 12 }),
    rule({ action: 'hide', selector: '#email', hosts: ['#card', '#inner'], hideMode: 'collapse', tag: 'p' }),
    rule({ action: 'text', selector: 'p.name', hosts: ['#card'], text: 'Sam Lee', tag: 'p' }),
  ]);
  await page.goto(PAGE);

  await expect(page.locator('#avatar')).toHaveCSS('filter', 'blur(12px)');
  await expect(page.locator('#email')).toHaveCSS('display', 'none');
  await expect(page.locator('#card .name')).toHaveText('Sam Lee');
});

test('a rule finds its element by text inside a shadow root when the selector stops matching', async ({ page, store }) => {
  await saveRules(store, [rule({ action: 'hide', selector: '#gone', hosts: ['#card'], hideMode: 'collapse', tag: 'p', fingerprint: 'Jane Doe' })]);
  await page.goto(PAGE);

  await expect(page.locator('#card .name')).toHaveCSS('display', 'none');
});

test('an element inside a shadow root can be picked, and its rule applies after a reload', async ({ page, worker }) => {
  await page.goto(PAGE);
  await expect(page.locator('#avatar')).toBeVisible();

  await sendToTab(worker, { type: 'veil:pick' });
  await page.locator('#avatar').hover();
  await page.locator('#avatar').click();
  await page.getByRole('button', { name: 'Hide' }).click();
  await page.getByRole('button', { name: /Remove from the layout/ }).click();
  await expect(page.locator('#avatar')).toBeHidden();

  const stored = await worker.evaluate((k) => chrome.storage.local.get(k), `rules:${HOST}`);
  expect(stored[`rules:${HOST}`]).toEqual([expect.objectContaining({ selector: '#avatar', hosts: ['#card'] })]);

  await page.reload();
  await expect(page.locator('#balance')).toBeVisible();
  await expect(page.locator('#avatar')).toBeHidden();
});

test('text inside a shadow root can be replaced in place', async ({ page, worker }) => {
  await page.goto(PAGE);
  await sendToTab(worker, { type: 'veil:pick' });
  await page.locator('#card .name').hover();
  await page.locator('#card .name').click();
  await page.getByRole('button', { name: 'Replace text' }).click();
  await page.keyboard.type('Sam Lee');
  await page.keyboard.press('Enter');

  await expect(page.locator('#card .name')).toHaveText('Sam Lee');
  await page.reload();
  await expect(page.locator('#card .name')).toHaveText('Sam Lee');
});
