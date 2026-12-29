const { test, expect, HOST } = require('./fixtures');

const PAGE = `http://${HOST}/rules.html`;

const rule = (patch) => ({
  id: patch.selector.replace(/\W/g, ''), action: 'hide', hideMode: 'collapse', tag: 'div', fingerprint: '',
  label: patch.selector, scope: 'site', page: PAGE, enabled: true, createdAt: 1, ...patch,
});
const saveRules = (store, list) => store({ [`rules:${HOST}`]: list });

// The text on Veil's toolbar icon for the active tab.
const badge = (worker) => worker.evaluate(async () => {
  const [tab] = await chrome.tabs.query({ active: true });
  return chrome.action.getBadgeText({ tabId: tab.id });
});

test('the toolbar badge counts the rules for the page', async ({ page, store, worker }) => {
  await saveRules(store, [rule({ selector: '#banner' }), rule({ selector: '#notice' })]);
  await page.goto(PAGE);
  await expect.poll(() => badge(worker)).toBe('2');
});

test('the toolbar badge warns when a rule finds no element on the page', async ({ page, store, worker }) => {
  await saveRules(store, [rule({ selector: '#banner' }), rule({ selector: '#gone' })]);
  await page.goto(PAGE);
  await expect.poll(() => badge(worker)).toBe('!');

  // The warning clears when the element appears.
  await page.evaluate(() => {
    const el = document.createElement('div');
    el.id = 'gone';
    document.body.append(el);
  });
  await expect.poll(() => badge(worker)).toBe('2');
});

test('picking again points a broken rule at the new element and keeps its settings', async ({ page, store, worker }) => {
  await saveRules(store, [rule({ selector: '#gone', action: 'blur', blur: 14, hideMode: undefined })]);
  await page.goto(PAGE);
  await expect.poll(() => badge(worker)).toBe('!');

  // As the popup's Pick again button does.
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true });
    await chrome.tabs.sendMessage(tab.id, { type: 'veil:pick', retarget: 'gone' });
  });
  await page.locator('#avatar').click();

  await expect(page.locator('#avatar')).toHaveCSS('filter', 'blur(14px)');
  await expect.poll(() => badge(worker)).toBe('1');
  const saved = await worker.evaluate((k) => chrome.storage.local.get(k), `rules:${HOST}`);
  expect(saved[`rules:${HOST}`]).toEqual([expect.objectContaining({ id: 'gone', selector: '#avatar', blur: 14 })]);
});
