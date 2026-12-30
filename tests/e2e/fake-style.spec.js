const { test, expect, HOST, dataConfig } = require('./fixtures');

const fakeConfig = (patch) => dataConfig({ style: 'fake', types: ['money', 'email'], ...patch });

// Presses the "show hidden data" shortcut, as the background script relays it.
const toggleReveal = (worker) => worker.evaluate(async () => {
  const [tab] = await chrome.tabs.query({ url: 'http://veil.test/*' });
  await chrome.tabs.sendMessage(tab.id, { type: 'veil:moneyReveal' });
});

test('fake style replaces each match with a value of the same shape', async ({ page, store }) => {
  await store(fakeConfig());
  await page.goto(`http://${HOST}/fake.html`);

  await expect(page.locator('#money')).toHaveText(/^Balance \$\d,\d{3}\.\d\d due$/);
  await expect(page.locator('#money')).not.toHaveText('Balance $1,240.50 due');
  await expect(page.locator('#email')).toHaveText(/^Write to [a-z]+\.[a-z]+@example\.com$/);
  await expect(page.locator('#email')).not.toHaveText(/jane/);
  await expect(page.locator('#plain')).toHaveText('Nothing secret here, 12 items');
});

test('fake style gives the same value the same placeholder', async ({ page, store }) => {
  await store(fakeConfig());
  await page.goto(`http://${HOST}/fake.html`);
  await expect(page.locator('#money')).not.toHaveText(/1,240\.50/);

  const amount = (id) => page.locator(id).innerText().then((t) => t.match(/\$[\d,.]+/)[0]);
  expect(await amount('#again')).toBe(await amount('#money'));
});

test('fake style replaces the digits of an amount split across elements', async ({ page, store }) => {
  await store(fakeConfig());
  await page.goto(`http://${HOST}/fake.html`);

  await expect(page.locator('#split')).toHaveText(/^\$\d,\d{3}$/);
  await expect(page.locator('#split')).not.toHaveText('$3,400');
});

test('fake style masks a matching input and leaves its value alone', async ({ page, store }) => {
  await store(fakeConfig());
  await page.goto(`http://${HOST}/fake.html`);

  await expect(page.locator('#input')).toHaveCSS('-webkit-text-security', 'disc');
  await expect(page.locator('#input')).toHaveValue('jane@example.com');
});

test('fake style covers content added after the page loads', async ({ page, store }) => {
  await store(fakeConfig());
  await page.goto(`http://${HOST}/fake.html`);
  await page.evaluate(() => {
    const p = document.createElement('p');
    p.id = 'late';
    p.textContent = 'Refund €99.00 sent';
    document.body.append(p);
  });

  await expect(page.locator('#late')).toHaveText(/^Refund €\d\d\.\d\d sent$/);
  await expect(page.locator('#late')).not.toHaveText(/99\.00/);
});

test('the reveal shortcut shows the original data, and hides it again', async ({ page, store, worker }) => {
  await store(fakeConfig());
  await page.goto(`http://${HOST}/fake.html`);
  await expect(page.locator('#money')).not.toHaveText(/1,240\.50/);
  const faked = await page.locator('#money').innerText();

  await toggleReveal(worker);
  await expect(page.locator('#money')).toHaveText('Balance $1,240.50 due');
  await expect(page.locator('#email')).toHaveText('Write to jane@example.com');
  await expect(page.locator('#split')).toHaveText('$3,400');

  await toggleReveal(worker);
  await expect(page.locator('#money')).toHaveText(faked);
});

test('turning fake style off puts the original text back', async ({ page, store }) => {
  await store(fakeConfig());
  await page.goto(`http://${HOST}/fake.html`);
  await expect(page.locator('#money')).not.toHaveText(/1,240\.50/);

  await store(fakeConfig({ enabled: false }));

  await expect(page.locator('#money')).toHaveText('Balance $1,240.50 due');
  await expect(page.locator('#split')).toHaveText('$3,400');
  await expect(page.locator('veil-money')).toHaveCount(0);
});

test('fake style replaces a value that the page updates later', async ({ page, store }) => {
  await store(fakeConfig());
  await page.goto(`http://${HOST}/fake.html`);
  await expect(page.locator('#money')).not.toHaveText(/1,240\.50/);

  await page.evaluate(() => { document.getElementById('money').textContent = 'Balance $2,000.00 due'; });

  await expect(page.locator('#money')).toHaveText(/^Balance \$\d,\d{3}\.\d\d due$/);
  await expect(page.locator('#money')).not.toHaveText(/2,000\.00/);
});
