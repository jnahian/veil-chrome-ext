const { test, expect, HOST } = require('./fixtures');

const PAGE = `http://${HOST}/rules.html`;
const OTHER = `http://${HOST}/other.html`;

// A saved rule as the picker creates it.
const rule = (patch) => ({
  id: patch.id || patch.selector.replace(/\W/g, ''),
  tag: 'div',
  fingerprint: '',
  label: patch.selector,
  scope: 'site',
  page: PAGE,
  enabled: true,
  createdAt: 1,
  ...patch,
});
const saveRules = (store, list) => store({ [`rules:${HOST}`]: list });

test('a blur rule blurs its element on every visit', async ({ page, store }) => {
  await saveRules(store, [rule({ action: 'blur', selector: '#avatar', blur: 12 })]);
  await page.goto(PAGE);

  await expect(page.locator('#avatar')).toHaveCSS('filter', 'blur(12px)');
  await page.reload();
  await expect(page.locator('#avatar')).toHaveCSS('filter', 'blur(12px)');
});

test('hide rules either keep the space or remove the element from the layout', async ({ page, store }) => {
  await saveRules(store, [
    rule({ action: 'hide', selector: '#banner', hideMode: 'keep' }),
    rule({ action: 'hide', selector: '#notice', hideMode: 'collapse' }),
  ]);
  await page.goto(PAGE);

  await expect(page.locator('#banner')).toHaveCSS('visibility', 'hidden');
  await expect(page.locator('#banner')).not.toHaveCSS('display', 'none');
  await expect(page.locator('#notice')).toHaveCSS('display', 'none');
});

test('a text rule replaces the text, and deleting the rule restores it', async ({ page, store }) => {
  await saveRules(store, [rule({ action: 'text', selector: 'h1', tag: 'h1', text: 'My dashboard' })]);
  await page.goto(PAGE);
  await expect(page.locator('#title')).toHaveText('My dashboard');

  await saveRules(store, []);
  await expect(page.locator('#title')).toHaveText('Account overview');
});

test('a page rule applies only on its own page, and a site rule applies everywhere', async ({ page, store }) => {
  await saveRules(store, [
    rule({ action: 'hide', selector: '#banner', hideMode: 'collapse', scope: 'page' }),
    rule({ action: 'hide', selector: '#notice', hideMode: 'collapse', scope: 'site' }),
  ]);

  await page.goto(PAGE);
  await expect(page.locator('#banner')).toBeHidden();
  await expect(page.locator('#notice')).toBeHidden();

  await page.goto(OTHER);
  await expect(page.locator('#banner')).toBeVisible();
  await expect(page.locator('#notice')).toBeHidden();
});

test('a pattern rule applies on every page whose path matches the pattern', async ({ page, store }) => {
  await saveRules(store, [
    rule({ action: 'hide', selector: '#banner', hideMode: 'collapse', scope: 'pattern', pattern: '/customers/*', page: `http://${HOST}/customers/123.html` }),
  ]);

  await page.goto(`http://${HOST}/customers/123.html`);
  await expect(page.locator('#notice')).toBeVisible();
  await expect(page.locator('#banner')).toBeHidden();

  await page.goto(`http://${HOST}/customers/456.html`);
  await expect(page.locator('#notice')).toBeVisible();
  await expect(page.locator('#banner')).toBeHidden();

  await page.goto(OTHER);
  await expect(page.locator('#banner')).toBeVisible();
});

test('the picker suggests a pattern for the page and saves a rule for similar pages', async ({ page, worker }) => {
  await page.goto(PAGE);
  // A single-page app changes the address and then its content.
  const visit = (path) => page.evaluate((p) => {
    history.pushState({}, '', p);
    document.body.append(document.createElement('p'));
  }, path);
  await visit('/customers/123/details');

  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true });
    await chrome.tabs.sendMessage(tab.id, { type: 'veil:pick' });
  });
  await page.locator('#banner').click();
  await page.getByRole('button', { name: 'Similar pages' }).click();
  await expect(page.getByLabel('Path pattern')).toHaveValue('/customers/*/details');
  await page.getByRole('button', { name: 'Hide' }).click();
  await page.getByRole('button', { name: /Remove from the layout/ }).click();
  await expect(page.locator('#banner')).toBeHidden();

  const saved = await worker.evaluate((k) => chrome.storage.local.get(k), `rules:${HOST}`);
  expect(saved[`rules:${HOST}`]).toEqual([
    expect.objectContaining({ selector: '#banner', scope: 'pattern', pattern: '/customers/*/details' }),
  ]);

  await visit('/customers/456/details');
  await expect(page.locator('#notice')).toBeVisible();
  await expect(page.locator('#banner')).toBeHidden();
  await visit('/customers/456/orders');
  await expect(page.locator('#banner')).toBeVisible();
});

test('an edited pattern is the one that the rule saves', async ({ page, worker }) => {
  await page.goto(`http://${HOST}/customers/123.html`);
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true });
    await chrome.tabs.sendMessage(tab.id, { type: 'veil:pick' });
  });
  await page.locator('#banner').click();
  await page.getByRole('button', { name: 'Similar pages' }).click();
  await expect(page.getByLabel('Path pattern')).toHaveValue('/customers/*');
  await page.getByLabel('Path pattern').fill('/customers/1*');
  await page.getByRole('button', { name: 'Hide' }).click();
  await page.getByRole('button', { name: /Remove from the layout/ }).click();
  await expect(page.locator('#banner')).toBeHidden();

  await page.goto(`http://${HOST}/customers/456.html`);
  await expect(page.locator('#notice')).toBeVisible();
  await expect(page.locator('#banner')).toBeVisible();
});

test('a turned-off rule does nothing, and pausing Veil stops all rules', async ({ page, store }) => {
  await saveRules(store, [
    rule({ action: 'hide', selector: '#banner', hideMode: 'collapse', enabled: false }),
    rule({ action: 'hide', selector: '#notice', hideMode: 'collapse' }),
  ]);
  await page.goto(PAGE);
  await expect(page.locator('#banner')).toBeVisible();
  await expect(page.locator('#notice')).toBeHidden();

  await store({ paused: true });
  await expect(page.locator('#notice')).toBeVisible();
});

test('a rule whose selector stops matching finds its element by text', async ({ page, store }) => {
  await saveRules(store, [
    rule({ action: 'hide', selector: 'p.old-class', tag: 'p', fingerprint: 'Hello, Jane', hideMode: 'collapse' }),
  ]);
  await page.goto(PAGE);

  await expect(page.locator('p.greeting')).toBeHidden();
});
