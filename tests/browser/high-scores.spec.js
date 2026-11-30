import { test, expect } from '@playwright/test';

// Complete a flight through the same simulation transitions as real gameplay.
async function finishFlight(page, score, won = false) {
  await page.evaluate(({ score, won }) => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.score = score;
    state.bullets = [];
    if (won) {
      state.asteroids = [];
      state.destroyed = state.settings.asteroidCount * 7;
    } else {
      state.lives = 1;
      state.ship.health = 1;
      state.ship.invulnerable = 0;
      state.asteroids = [{ id: 100, x: state.ship.x, y: state.ship.y, vx: 0, vy: 0, size: 3, angle: 0, spin: 0 }];
    }
    api.setState(state);
    api.advance();
  }, { score, won });
  await expect(page.getByTestId('game-status')).toHaveText(won ? 'Миссия выполнена' : 'Полёт завершён');
}

test('best score survives replay and reload, improves on victory and is per mission', async ({ page }) => {
  await page.goto('/?mission=first-flight');
  await expect(page.getByTestId('best-score')).toHaveText('0');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await finishFlight(page, 250);
  await expect(page.getByTestId('best-score')).toHaveText('250');

  await page.getByRole('button', { name: 'Начать заново', exact: true }).click();
  await expect(page.getByTestId('score')).toHaveText('0');
  await expect(page.getByTestId('best-score')).toHaveText('250');
  await finishFlight(page, 100);
  await expect(page.getByTestId('best-score')).toHaveText('250');

  await page.reload();
  await expect(page.getByTestId('best-score')).toHaveText('250');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await finishFlight(page, 500, true);
  await expect(page.getByTestId('best-score')).toHaveText('500');

  await page.getByLabel('Миссия', { exact: true }).selectOption('rock-garden');
  await expect(page.getByTestId('best-score')).toHaveText('0');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await finishFlight(page, 150);
  await expect(page.getByTestId('best-score')).toHaveText('150');
  await page.getByLabel('Миссия', { exact: true }).selectOption('first-flight');
  await expect(page.getByTestId('best-score')).toHaveText('500');
  await page.reload();
  await expect(page.getByTestId('best-score')).toHaveText('500');
});

test('blocked browser storage preserves records for the current page without breaking play', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Storage blocked', 'SecurityError'); },
    });
  });
  await page.goto('/?mission=first-flight');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await finishFlight(page, 250);
  await expect(page.getByTestId('best-score')).toHaveText('250');
  await page.getByRole('button', { name: 'Начать заново', exact: true }).click();
  await finishFlight(page, 100);
  await expect(page.getByTestId('best-score')).toHaveText('250');
  await page.getByLabel('Миссия', { exact: true }).selectOption('rock-garden');
  await expect(page.getByTestId('best-score')).toHaveText('0');
  await page.getByLabel('Миссия', { exact: true }).selectOption('first-flight');
  await expect(page.getByTestId('best-score')).toHaveText('250');
  expect(errors).toEqual([]);
});
