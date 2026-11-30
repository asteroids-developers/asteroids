import { test, expect } from '@playwright/test';

const share = page => page.getByRole('button', { name: 'Поделиться миссией' });

async function mockClipboard(page, behavior) {
  await page.addInitScript(behavior => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: behavior === 'missing' ? undefined : {
      writeText: async text => {
        if (behavior === 'denied') throw new Error('Permission denied');
        window.copiedMissionLink = text;
      },
    } });
  }, behavior);
}

test('copies selected mission and the link opens its briefing', async ({ page, context }) => {
  await mockClipboard(page, 'allowed');
  await page.goto('/?mission=first-flight&unrelated=value#old-section');
  await page.getByRole('combobox', { name: 'Миссия' }).selectOption('short-dash');
  await share(page).click();
  await expect(page.locator('#share-status')).toHaveText('Ссылка скопирована');
  const url = await page.evaluate(() => window.copiedMissionLink);
  expect(new URL(url).search).toBe('?mission=short-dash');
  expect(new URL(url).hash).toBe('');
  const recipient = await context.newPage();
  await recipient.goto(url);
  await expect(recipient.getByRole('combobox', { name: 'Миссия' })).toHaveValue('short-dash');
  await expect(recipient.getByTestId('game-status')).toHaveText('Ожидание старта');
});

for (const behavior of ['denied', 'missing']) {
  test(`manual copying works with ${behavior} clipboard`, async ({ page }) => {
    await mockClipboard(page, behavior);
    await page.goto('/?mission=barbie-dream-orbit');
    await share(page).click();
    const link = page.getByRole('textbox', { name: 'Ссылка на миссию' });
    await expect(link).toBeVisible();
    await expect(link).toHaveValue(/\?mission=barbie-dream-orbit$/);
    await expect(link).toBeFocused();
    expect(await link.evaluate(el => el.selectionEnd - el.selectionStart)).toBe((await link.inputValue()).length);
    await page.getByRole('combobox', { name: 'Миссия' }).selectOption('first-flight');
    await expect(link).toBeHidden();
    await expect(page.locator('#share-status')).toBeEmpty();
    await share(page).click();
    await expect(link).toHaveValue(/\?mission=first-flight$/);
  });
}

test('keeps deployment path and falls back to the actual selected mission', async ({ page }) => {
  await mockClipboard(page, 'allowed');
  await page.goto('/asteroids/?mission=unknown');
  await share(page).click();
  await expect(page.locator('#share-status')).toHaveText('Ссылка скопирована');
  const url = new URL(await page.evaluate(() => window.copiedMissionLink));
  expect(url.pathname).toBe('/asteroids/');
  expect(url.search).toBe('?mission=first-flight');
});

test('a delayed clipboard rejection cannot show a link for the previous mission', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: () => new Promise((resolve, reject) => { window.rejectCopy = () => reject(new Error('denied')); }),
    } });
  });
  await page.goto('/');
  await share(page).click();
  await page.getByRole('combobox', { name: 'Миссия' }).selectOption('short-dash');
  await page.evaluate(() => window.rejectCopy());
  await expect(page.getByRole('textbox', { name: 'Ссылка на миссию' })).toBeHidden();
  await expect(page.locator('#share-status')).toBeEmpty();
});

test('manual link fits a narrow viewport', async ({ page }) => {
  await mockClipboard(page, 'denied');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await share(page).click();
  await expect(page.getByRole('textbox', { name: 'Ссылка на миссию' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
