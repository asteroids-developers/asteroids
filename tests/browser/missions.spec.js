import { test, expect } from '@playwright/test';

test('mission selection updates the briefing and the simulation', async ({ page }) => {
  await page.goto('/');
  const picker = page.getByLabel('Миссия', { exact: true });
  expect(await picker.locator('option').count()).toBeGreaterThanOrEqual(2);
  await picker.selectOption('rock-garden');
  await expect(page.getByRole('heading', { name: 'Плотный пояс', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(picker).toBeDisabled();
  const settings = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().settings);
  expect(settings).toEqual({ seed: 2026, asteroidCount: 8, asteroidSpeed: 1.6, mode: 'survival', durationSeconds: 60, spawnIntervalSeconds: 1.25, ufoEnabled: false });
});

test('a finished flight permits choosing a different mission', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.lives = 1;
    state.ship.invulnerable = 0;
    state.asteroids = [{ id: 100, x: state.ship.x, y: state.ship.y, vx: 0, vy: 0, size: 3, angle: 0, spin: 0 }];
    api.setState(state);
    api.advance();
  });
  const picker = page.getByLabel('Миссия', { exact: true });
  await expect(picker).toBeEnabled();
  await picker.selectOption('rock-garden');
  await expect(page.getByRole('heading', { name: 'Готовы к вылету?' })).toBeVisible();
  await expect(page.getByTestId('score')).toHaveText('0');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(page.getByTestId('lives')).toHaveText('3');
});

test('limited ammo is visible, runs out and resets on replay', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  const ammo = page.getByTestId('ammo');
  await expect(ammo).toBeHidden();

  await page.getByLabel('Миссия', { exact: true }).selectOption('last-magazine');
  await expect(ammo).toBeVisible();
  await expect(ammo).toHaveText('24');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.keyboard.down('Space');
  await page.clock.runFor(5000);
  await expect(ammo).toHaveText('0');
  await expect(page.getByTestId('game-status')).toHaveText('Полёт идёт');

  await page.clock.runFor(1300);
  await page.keyboard.up('Space');
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().bullets)).toHaveLength(0);

  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.elapsed = state.settings.durationSeconds - 0.01;
    api.setState(state);
    api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Миссия выполнена' })).toBeVisible();
  await page.getByRole('button', { name: 'Повторить миссию', exact: true }).click();
  await expect(ammo).toHaveText('24');
});
