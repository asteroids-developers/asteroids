import { test, expect } from '@playwright/test';

test('Block Rift uses the voxel theme, scores Guard hits and resets on replay', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const root = page.locator('html');
  const picker = page.getByLabel('Миссия', { exact: true });
  await expect(root).toHaveAttribute('data-theme', 'classic');
  await picker.selectOption('block-rift');
  await expect(page.getByRole('heading', { name: 'Кубический разлом', exact: true })).toBeVisible();
  await expect(root).toHaveAttribute('data-theme', 'voxel');
  await expect(page.locator('#field-label')).toHaveText('КУБЫ');
  await expect(page.getByTestId('field-value')).toHaveText('5');
  await expect(page.getByTestId('objective')).toHaveText('Переживите атаку Стража · 45 секунд');
  await expect(page.getByTestId('objective-progress')).toHaveText('Осталось 45 с · Стражей сбито: 0');
  await expect(page.locator('.flash-warning')).toBeVisible();

  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(page.locator('#oiia-track')).toHaveJSProperty('paused', true);
  await expect(page.locator('.oiia-cats')).toBeVisible();
  await page.getByRole('button', { name: 'Пауза', exact: true }).click();
  const shot = await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const initial = api.getState();
    initial.asteroids = [];
    initial.spawnCountdown = 2;
    initial.ufoCountdown = 0;
    api.setState(initial);
    api.advance();

    const scene = api.getState();
    Object.assign(scene.ufo, { x: scene.ship.x - 60, y: scene.ship.y, vx: 0, cooldown: 0 });
    api.setState(scene);
    api.advance();
    const fired = api.getState().enemyBullets[0];
    for (let frame = 0; frame < 18; frame++) api.advance();
    return fired;
  });
  expect(shot).toMatchObject({ vx: 210, vy: 0 });
  await expect(page.getByTestId('lives')).toHaveText('2');

  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    Object.assign(state.ufo, { x: state.ship.x, y: state.ship.y - 60, cooldown: 1.5 });
    api.setState(state);
  });
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await page.keyboard.down('Space');
  await expect(page.getByTestId('score')).toHaveText('200');
  await page.keyboard.up('Space');
  await expect(page.getByTestId('objective-progress')).toContainText('Стражей сбито: 1');

  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.elapsed = state.settings.durationSeconds - 0.01;
    api.setState(state);
    api.advance();
  });
  await expect(page.getByText('Вы пережили атаку Стража. Ваш результат: 200 очков.')).toBeVisible();
  await page.getByRole('button', { name: 'Повторить миссию', exact: true }).click();
  await expect(root).toHaveAttribute('data-theme', 'voxel');
  await expect(page.getByTestId('score')).toHaveText('0');
  await expect(page.getByTestId('lives')).toHaveText('3');
  await expect(page.getByTestId('objective-progress')).toContainText('Стражей сбито: 0');
});

test('the voxel briefing and start control fit the arena at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/?mission=block-rift');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'voxel');
  const arena = await page.locator('.arena').boundingBox();
  const card = await page.locator('.overlay-card').boundingBox();
  expect(card.y).toBeGreaterThanOrEqual(arena.y);
  expect(card.y + card.height).toBeLessThanOrEqual(arena.y + arena.height);
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(page.getByTestId('game-status')).toHaveText('Полёт идёт');
});
