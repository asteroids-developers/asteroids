import { test, expect } from '@playwright/test';

async function finishFlight(page, score, won = false) {
  await page.getByRole('button', { name: /Начать полёт|Начать заново|Повторить миссию/ }).click();
  await page.evaluate(({ score, won }) => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.score = score;
    if (won) {
      state.asteroids = [];
    } else {
      state.lives = 1;
      state.ship.invulnerable = 0;
      state.asteroids = [{ id: 100, x: state.ship.x, y: state.ship.y, vx: 0, vy: 0, size: 3, angle: 0, spin: 0 }];
    }
    api.setState(state);
    api.advance();
  }, { score, won });
  await expect(page.getByTestId('game-status')).toHaveText(won ? 'Миссия выполнена' : 'Полёт завершён');
}

test('records survive restart and reload and are isolated by mission', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('best-score')).toHaveText('0');
  await finishFlight(page, 250);
  await expect(page.locator('#overlay-copy')).toContainText('Новый личный рекорд!');
  await expect(page.getByTestId('best-score')).toHaveText('250');
  await finishFlight(page, 100);
  await expect(page.locator('#overlay-copy')).not.toContainText('Новый личный рекорд!');
  await expect(page.getByTestId('best-score')).toHaveText('250');
  await page.reload();
  await expect(page.getByTestId('best-score')).toHaveText('250');
  await page.getByRole('combobox', { name: 'Миссия' }).selectOption('short-dash');
  await expect(page.getByTestId('best-score')).toHaveText('0');
  await page.getByRole('combobox', { name: 'Миссия' }).selectOption('first-flight');
  await finishFlight(page, 500, true);
  await expect(page.getByTestId('best-score')).toHaveText('500');
});

test('blocked local storage does not prevent completing and repeating a flight', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
  });
  await page.goto('/');
  await finishFlight(page, 250);
  await expect(page.getByTestId('best-score')).toHaveText('250');
  await finishFlight(page, 100, true);
  await expect(page.getByTestId('best-score')).toHaveText('250');
});
