const { test, expect, HOST } = require('./fixtures');

const PAGE = `http://${HOST}/list.html`;

// Starts the picker in the active tab, as the toolbar shortcut does.
const pick = (worker) => worker.evaluate(async () => {
  const [tab] = await chrome.tabs.query({ active: true });
  await chrome.tabs.sendMessage(tab.id, { type: 'veil:pick' });
});
const emails = (page) => page.locator('#rows td:nth-child(2)');

test('one rule hides the same cell in every row, including rows that load later or move', async ({ page, worker }) => {
  await page.goto(PAGE);
  await pick(worker);
  await emails(page).nth(1).click();
  await page.getByRole('button', { name: 'All 3 elements like this' }).click();
  await page.getByRole('button', { name: 'Hide' }).click();
  await page.getByRole('button', { name: /keep the space/ }).click();

  for (const cell of await emails(page).all()) await expect(cell).toHaveCSS('visibility', 'hidden');
  await expect(page.locator('#rows td:nth-child(1)').first()).toHaveCSS('visibility', 'visible');
  await expect(page.locator('th').nth(1)).toHaveCSS('visibility', 'visible');

  const saved = await worker.evaluate((k) => chrome.storage.local.get(k), `rules:${HOST}`);
  expect(saved[`rules:${HOST}`]).toEqual([expect.objectContaining({ action: 'hide', all: true })]);

  // A new first row moves every other row down.
  await page.evaluate(() => {
    const rows = document.querySelector('#rows');
    const row = rows.rows[0].cloneNode(true);
    row.cells[1].textContent = 'new@mail.example';
    rows.prepend(row);
  });
  await expect(emails(page)).toHaveCount(4);
  for (const cell of await emails(page).all()) await expect(cell).toHaveCSS('visibility', 'hidden');
});

test('one rule blurs the same part of every card, and still does after a reload', async ({ page, worker }) => {
  await page.goto(PAGE);
  await pick(worker);
  await page.locator('.price').first().click();
  await page.getByRole('button', { name: 'All 2 elements like this' }).click();
  await page.getByRole('button', { name: 'Blur' }).click();
  await page.getByRole('button', { name: 'Save blur' }).click();

  await page.reload();
  for (const price of await page.locator('.price').all()) await expect(price).toHaveCSS('filter', 'blur(8px)');
  await expect(page.locator('.card h2').first()).toHaveCSS('filter', 'none');
});

test('an element with nothing like it around offers no group option', async ({ page, worker }) => {
  await page.goto(PAGE);
  await pick(worker);
  await page.locator('#title').click();
  await expect(page.getByRole('button', { name: 'Hide' })).toBeVisible();
  await expect(page.getByRole('button', { name: /elements like this/ })).toBeHidden();
});

test('one rule replaces the text of the same cell in every row', async ({ page, worker }) => {
  await page.goto(PAGE);
  await pick(worker);
  await emails(page).first().click();
  await page.getByRole('button', { name: 'All 3 elements like this' }).click();
  await page.getByRole('button', { name: 'Replace text' }).click();
  await page.keyboard.type('hidden@example.com');
  await page.keyboard.press('Enter');

  await expect(emails(page)).toHaveText(['hidden@example.com', 'hidden@example.com', 'hidden@example.com']);
  await page.reload();
  await expect(emails(page)).toHaveText(['hidden@example.com', 'hidden@example.com', 'hidden@example.com']);

  // Deleting the rule puts every original back.
  await worker.evaluate((k) => chrome.storage.local.set({ [k]: [] }), `rules:${HOST}`);
  await expect(emails(page)).toHaveText(['arjun@mailbox.example', 'sofia@posta.example', 'dkim@inbox.example']);
});
