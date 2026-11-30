import { test, expect } from '@playwright/test';
const action = (page, name) => page.locator(`[data-rescue-action="${name}"]`);
async function start(page) {
  await page.goto('/?mission=beyond-frame');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(action(page, 'signal')).toBeEnabled();
}
test('page rescue wins with keyboard-only native buttons', async ({ page }) => {
  await start(page);
  await expect(page.locator('#page-ship')).toBeVisible();
  for (const name of ['signal', 'power', 'coordinates', 'airlock']) {
    const button = action(page, name);
    await expect(button).toBeEnabled();
    for (let i = 0; i < 30; i++) {
      if (await button.evaluate(el => el === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(button).toBeDisabled();
  }
  await expect(page.getByRole('heading', { name: 'Вы спасли корабль. И вышли за рамки.' })).toBeVisible();
  await expect(page.locator('#page-ship')).toHaveCount(0);
  await expect(page.getByTestId('score')).toHaveText('300');
});
test('pause freezes page actions, restart resets and mission change cleans up', async ({ page }) => {
  await start(page);
  await action(page, 'signal').click();
  await expect(action(page, 'power')).toBeEnabled();
  await page.getByRole('button', { name: 'Пауза', exact: true }).click();
  await expect(action(page, 'power')).toBeDisabled();
  await page.waitForTimeout(150);
  await expect(page.getByTestId('objective-progress')).toContainText('1 / 3');
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await expect(action(page, 'power')).toBeEnabled();
  await page.getByRole('button', { name: 'Начать заново', exact: true }).click();
  await expect(action(page, 'signal')).toBeEnabled();
  await expect(page.getByTestId('objective-progress')).toContainText('0 / 3');
  await page.getByLabel('Миссия', { exact: true }).selectOption('first-flight');
  await expect(page.locator('#page-ship')).toHaveCount(0);
  await expect(page.locator('.rescue-radio')).toBeHidden();
  await expect(action(page, 'signal')).toBeHidden();
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(page.getByTestId('game-status')).toHaveText('Полёт идёт');
});
test('390px reduced motion keeps targets in the page and exit available', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page);
  for (const name of ['signal', 'power', 'coordinates']) {
    const button = action(page, name);
    await button.scrollIntoViewIfNeeded();
    const box = await button.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44);
    await button.click();
    await expect(button).toBeDisabled();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 430, height: 844 });
  await page.getByRole('button', { name: 'Выйти из миссии', exact: true }).click();
  await expect(page.locator('#page-ship')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Первый вылет', exact: true })).toBeVisible();
});

test('detour restores rescue mission selection and progress', async ({ page }) => {
  await start(page);
  await action(page, 'signal').click();
  await expect(action(page, 'power')).toBeEnabled();
  await page.getByRole('button', { name: 'Сыграть наоборот', exact: true }).click();
  await page.getByRole('button', { name: 'Начать', exact: true }).click();
  await page.getByRole('button', { name: 'Вернуться к миссии', exact: true }).click();
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  await expect(page.getByLabel('Миссия', { exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await expect(action(page, 'power')).toBeEnabled();
  await page.getByLabel('Миссия', { exact: true }).selectOption('first-flight');
  await expect(page.locator('#page-ship')).toHaveCount(0);
});

test('idle and unchanged rescue controls do not replace beacon text nodes', async ({ page }) => {
  const replacements = () => page.evaluate(() => new Promise(resolve => {
    let count = 0;
    const observer = new MutationObserver(records => { count += records.length; });
    for (const button of document.querySelectorAll('.rescue-beacon')) {
      observer.observe(button, { childList: true });
    }
    let frames = 0;
    function frame() {
      if (++frames < 12) requestAnimationFrame(frame);
      else { observer.disconnect(); resolve(count); }
    }
    requestAnimationFrame(frame);
  }));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Начать полёт', exact: true })).toBeVisible();
  expect(await replacements()).toBe(0);
  await start(page);
  expect(await replacements()).toBe(0);
  await action(page, 'signal').click();
  await expect(action(page, 'signal')).toHaveText('✓ Связь установлена');
  await expect(action(page, 'power')).toBeEnabled();
  expect(await replacements()).toBe(0);
});


test('page rescue does not load external page media', async ({ page, baseURL }) => {
  const externalRequests = [];
  page.on('request', request => {
    if (new URL(request.url()).origin !== new URL(baseURL).origin) externalRequests.push(request.url());
  });
  await start(page);
  await expect(page.locator('.video-panel')).toBeHidden();
  await expect(page.locator('.video-panel iframe')).not.toHaveAttribute('src');
  await action(page, 'signal').click();
  await expect(action(page, 'power')).toBeEnabled();
  expect(externalRequests).toEqual([]);
});
