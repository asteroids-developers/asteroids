import { test, expect } from '@playwright/test';

test('Storm Belt lightning shows a weapon warning and firing resumes after it clears', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Миссия', { exact: true }).selectOption('storm-belt');
  await expect(page.getByRole('heading', { name: 'Грозовой пояс', exact: true })).toBeVisible();
  await page.getByLabel('Отключить визуальные эффекты').check();
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.getByRole('button', { name: 'Пауза', exact: true }).click();
  const hitAt = await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.lightning = [{ x: state.ship.x, y: state.ship.y, vx: 0, vy: 0, ttl: 1 }];
    for (const rock of state.asteroids) {
      Object.assign(rock, { vx: 0, vy: 0 });
      if (rock.alien) rock.alien.cooldown = 10;
    }
    api.setState(state);
    api.advance();
    return api.getState().elapsed;
  });
  const warning = page.getByText('Оружие отключено', { exact: true });
  await expect(warning).toBeVisible();
  await expect(page.getByTestId('lives')).toHaveText('3');
  await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getState().elapsed)).toBe(hitAt);
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await page.keyboard.down('Space');
  try {
    await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getState().elapsed))
      .toBeGreaterThan(hitAt + 0.15);
    expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().bullets)).toHaveLength(0);
    await expect(warning).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getState().bullets.length))
      .toBeGreaterThan(0);
  } finally {
    await page.keyboard.up('Space');
  }
});
