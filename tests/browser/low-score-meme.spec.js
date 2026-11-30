import { test, expect } from '@playwright/test';

async function finish(page, score, won = false) {
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(({ score, won }) => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.score = score;
    if (won) {
      state.asteroids = [];
    } else {
      state.lives = 1;
      state.ship.health = 1;
      state.ship.invulnerable = 0;
      state.asteroids = [{ id: 100, x: state.ship.x, y: state.ship.y, vx: 0, vy: 0, size: 3, angle: 0, spin: 0 }];
    }
    api.setState(state);
    api.advance();
  }, { score, won });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/?mission=ai-exam');
  await page.getByRole('checkbox', { name: 'Отключить визуальные эффекты' }).check();
  await expect(page.getByRole('combobox', { name: 'Миссия' })).toHaveValue('ai-exam');
  await expect(page.locator('#mission-title')).toHaveText('Экзамен для ИИ');
  await expect(page.locator('#low-score-meme')).toBeHidden();
});

for (const score of [0, 99, 100, 250]) {
  test(`defeat with ${score} points respects the 100-point threshold`, async ({ page }) => {
    await finish(page, score);
    await expect(page.getByTestId('game-status')).toHaveText('Полёт завершён');
    const meme = page.locator('#low-score-meme');
    if (score < 100) {
      await expect(meme).toBeVisible();
      await expect.poll(() => meme.evaluate(img => img.naturalWidth)).toBe(640);
    } else {
      await expect(meme).toBeHidden();
    }
    await page.getByRole('button', { name: 'Начать заново', exact: true }).click();
    await expect(meme).toBeHidden();
    await expect(page.getByTestId('game-status')).toHaveText('Полёт идёт');
  });
}

test('victory with a low score never displays the meme', async ({ page }) => {
  await finish(page, 0, true);
  await expect(page.getByTestId('game-status')).toHaveText('Миссия выполнена');
  await expect(page.locator('#low-score-meme')).toBeHidden();
});

test('changing missions clears the previous result image', async ({ page }) => {
  await finish(page, 20);
  await expect(page.locator('#low-score-meme')).toBeVisible();
  await page.getByRole('combobox', { name: 'Миссия' }).selectOption('first-flight');
  await expect(page.locator('#low-score-meme')).toBeHidden();
  await expect(page.getByTestId('game-status')).toHaveText('Ожидание старта');
});

test('a low-score defeat in First Flight does not display the meme', async ({ page }) => {
  await page.getByRole('combobox', { name: 'Миссия' }).selectOption('first-flight');
  await finish(page, 0);
  await expect(page.getByTestId('game-status')).toHaveText('Полёт завершён');
  await expect(page.locator('#low-score-meme')).toBeHidden();
});

test('mobile defeat screen keeps the image and restart accessible', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await finish(page, 0);
  await page.locator('#low-score-meme').scrollIntoViewIfNeeded();
  await expect(page.locator('#low-score-meme')).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Начать заново', exact: true }).click();
  await expect(page.getByTestId('game-status')).toHaveText('Полёт идёт');
});
