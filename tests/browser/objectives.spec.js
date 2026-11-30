import { test, expect } from '@playwright/test';

test('clear mission shows a finite objective, wins and resets on replay', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('objective')).toHaveText('Очистите одну волну');
  await expect(page.getByTestId('objective-progress')).toHaveText('Попадания: 0 / 21');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.destroyed = 20;
    state.asteroids = [{ id: 100, x: 100, y: 100, vx: 0, vy: 0, size: 1, angle: 0, spin: 0 }];
    state.bullets = [{ id: 101, x: 100, y: 100, vx: 0, vy: 0, ttl: 1 }];
    api.setState(state);
    api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Миссия выполнена' })).toBeVisible();
  await expect(page.getByTestId('objective-progress')).toHaveText('Попадания: 21 / 21');
  await expect(page.getByLabel('Миссия', { exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Пауза', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Повторить миссию', exact: true }).click();
  await expect(page.getByTestId('objective-progress')).toHaveText('Попадания: 0 / 21');
  await expect(page.getByTestId('score')).toHaveText('0');
  await expect(page.getByTestId('lives')).toHaveText('3');
});

test('survival shows its timer, freezes on pause and wins at the deadline', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Миссия', { exact: true }).selectOption('rock-garden');
  await expect(page.getByTestId('objective')).toHaveText('Продержитесь 60 секунд');
  await expect(page.getByTestId('objective-progress')).toHaveText('Осталось 60 с');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.elapsed = 10;
    state.ship.invulnerable = 100;
    api.setState(state);
  });
  await page.keyboard.press('KeyP');
  const time = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().elapsed);
  const text = await page.getByTestId('objective-progress').textContent();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().elapsed)).toBe(time);
  await expect(page.getByTestId('objective-progress')).toHaveText(text);
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.elapsed = 59.99;
    api.setState(state);
    api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Миссия выполнена' })).toBeVisible();
  await expect(page.getByTestId('objective-progress')).toHaveText('Осталось 0 с');
  const terminal = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().elapsed);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().elapsed)).toBe(terminal);
  await page.getByRole('button', { name: 'Повторить миссию', exact: true }).click();
  await expect(page.getByTestId('objective-progress')).toHaveText('Осталось 60 с');
});

test('last-life collision at the deadline displays defeat rather than victory', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Миссия', { exact: true }).selectOption('rock-garden');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.elapsed = 59.99;
    state.lives = 1;
    state.ship.invulnerable = 0;
    state.asteroids = [{ id: 100, x: state.ship.x, y: state.ship.y, vx: 0, vy: 0, size: 3, angle: 0, spin: 0 }];
    api.setState(state);
    api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Полёт завершён' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Миссия выполнена' })).toBeHidden();
});

for (const mission of ['rock-garden', 'barbie-dream-orbit']) {
  test(`left-edge seam fragments return to the visible field in ${mission}`, async ({ page }) => {
    await page.goto('/?mission=' + mission);
    await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
    const result = await page.evaluate(() => {
      const api = window.__ASTEROIDS_TEST__;
      const state = api.getState();
      Object.assign(state.ship, { x: 60, y: 100, vx: 0, vy: 0, invulnerable: 0 });
      state.asteroids = [{ id: 100, x: -30, y: 100, vx: -60, vy: 0, size: 3, angle: 0, spin: 0 }];
      state.bullets = [{ id: 101, x: 0, y: 100, vx: 550, vy: 0, ttl: 1 }];
      state.nextId = 200;
      state.spawnCountdown = 10;
      if (state.rally) state.rally.pickups = [];
      api.setState(state);
      api.advance();
      const returning = api.getState().asteroids.find(piece => piece.vx > 0);
      api.advance();
      const remainingIds = api.getState().asteroids.map(piece => piece.id);
      for (let frame = 0; frame < 120 && api.getState().lives === 3; frame++) api.advance();
      return { returningId: returning.id, remainingIds, lives: api.getState().lives };
    });
    expect(result.remainingIds).toEqual([result.returningId]);
    expect(result.lives).toBe(2);
    await expect(page.getByTestId('lives')).toHaveText('2');
    await expect(page.getByTestId('score')).toHaveText('20');
  });
}
