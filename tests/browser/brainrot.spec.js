import { test, expect } from '@playwright/test';

test('brainrot has a playable pilot, bomb finale, pause and deterministic replay', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto('/?mission=brainrot-tsar-bomba');
  await expect(page.getByRole('heading', { name: 'Брейнрот: Царь-бомба', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'brainrot');
  await expect(page.getByTestId('objective-progress')).toHaveText('До взрыва: 40 с');
  await expect(page.locator('#field-label')).toHaveText('БРЕЙНРОТЫ');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  const initial = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down('Space');
  await page.clock.runFor(350);
  const moving = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  expect(moving.ship.vy).toBeLessThan(-10);
  expect(moving.bullets.length).toBeGreaterThan(0);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('Space');
  await page.screenshot({ path: testInfo.outputPath('brainrot-flight.png'), fullPage: true });
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.elapsed = 38;
    state.ship.invulnerable = 100;
    state.asteroids = [
      { id: 901, x: 480, y: 320, size: 3, vx: 0, vy: 0, angle: 0, spin: 0 },
      { id: 902, x: 900, y: 600, size: 1, vx: 0, vy: 0, angle: 0, spin: 0 },
    ];
    api.setState(state);
  });
  await expect(page.getByTestId('objective-progress')).toHaveText('Бомба на подлёте · 2 с');
  await page.clock.runFor(2200);
  await expect(page.getByTestId('objective')).toHaveText('Царь-бомба: ударная волна');
  await expect(page.locator('#overlay')).toBeHidden();
  await page.clock.runFor(800);
  await page.screenshot({ path: testInfo.outputPath('brainrot-blast.png'), fullPage: true });
  await page.keyboard.press('KeyP');
  const paused = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  expect(paused.doomsday.phase).toBe('blast');
  await page.clock.runFor(1000);
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(paused);
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await page.clock.runFor(3200);
  await expect(page.getByRole('heading', { name: 'Брейнрот обнулён!' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('brainrot-victory.png'), fullPage: true });
  const ended = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  expect(ended.status).toBe('won');
  expect(ended.asteroids).toEqual([]);
  expect(ended.doomsday.eliminated).toBeGreaterThanOrEqual(2);
  await expect(page.getByLabel('Миссия', { exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Повторить миссию', exact: true }).click();
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(initial);
  expect(errors).toEqual([]);
});

test('losing before the bomb permits switching back to the classic game', async ({ page }) => {
  await page.goto('/');
  const picker = page.getByLabel('Миссия', { exact: true });
  await picker.selectOption('brainrot-tsar-bomba');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(picker).toBeDisabled();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.lives = 1;
    state.ship.invulnerable = 0;
    state.asteroids = [{ id: 901, x: state.ship.x, y: state.ship.y, size: 3, vx: 0, vy: 0, angle: 0, spin: 0 }];
    api.setState(state);
    api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Мемы оказались сильнее' })).toBeVisible();
  await picker.selectOption('first-flight');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'classic');
  await expect(page.locator('#field-label')).toHaveText('АСТЕРОИДЫ');
  await expect(page.getByTestId('objective')).toHaveText('Очистите одну волну');
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().doomsday)).toBeUndefined();
});

test('an escape detour preserves the bomb animation and the brainrot victory result', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto('/?mission=brainrot-tsar-bomba');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.elapsed = state.settings.durationSeconds - 0.01;
    state.ship.invulnerable = 100;
    api.setState(state);
    api.advance();
  });
  await page.clock.runFor(400);
  const blast = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  expect(blast.doomsday.phase).toBe('blast');
  await page.getByRole('button', { name: 'Сыграть наоборот', exact: true }).click();
  await page.getByRole('button', { name: 'Начать', exact: true }).click();
  await page.clock.runFor(500);
  await page.getByRole('button', { name: 'Вернуться к миссии', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'brainrot');
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  await expect(page.getByTestId('objective')).toHaveText('Царь-бомба: ударная волна');
  await page.clock.runFor(1000);
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(blast);
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await page.clock.runFor(3200);
  await expect(page.getByRole('heading', { name: 'Брейнрот обнулён!' })).toBeVisible();
  const victory = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await page.getByRole('button', { name: 'Сыграть наоборот', exact: true }).click();
  await page.getByRole('button', { name: 'Вернуться к миссии', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Брейнрот обнулён!' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Повторить миссию', exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(victory);
});

test('brainrot can be completed with normal keyboard controls and damage', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto('/?mission=brainrot-tsar-bomba');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down('Space');
  await page.clock.runFor(44000);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('Space');
  await expect(page.getByRole('heading', { name: 'Брейнрот обнулён!' })).toBeVisible();
  await expect(page.getByTestId('field-value')).toHaveText('0');
  expect(Number(await page.getByTestId('lives').textContent())).toBeGreaterThan(0);
});
