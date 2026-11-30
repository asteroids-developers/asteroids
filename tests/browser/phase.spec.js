import { test, expect } from '@playwright/test';

test('phase mission switches once per press, pauses its cooldown and resets after victory', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto('/?mission=phase-shift');
  await expect(page.getByRole('heading', { name: 'Фазовый сдвиг', exact: true })).toBeVisible();
  await expect(page.locator('#phase-control')).toBeVisible();
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  const initial = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await expect(page.getByTestId('objective-progress')).toHaveText('Цели I: 2 / II: 2 · E: готово');
  await page.keyboard.down('KeyE');
  await page.clock.runFor(100);
  await expect(page.getByTestId('objective')).toHaveText('Слой II · Очистите оба слоя');
  await page.keyboard.press('KeyP');
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  const paused = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await page.clock.runFor(1200);
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(paused);
  await page.keyboard.up('KeyE');
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await page.clock.runFor(850);
  await page.keyboard.down('KeyE');
  await page.clock.runFor(950);
  await expect(page.getByTestId('objective')).toHaveText('Слой I · Очистите оба слоя');
  await page.clock.runFor(1000);
  await expect(page.getByTestId('objective')).toHaveText('Слой I · Очистите оба слоя');
  await page.keyboard.up('KeyE');
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState(); state.asteroids = [];
    api.setState(state); api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Оба слоя очищены' })).toBeVisible();
  await page.getByRole('button', { name: 'Повторить миссию', exact: true }).click();
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(initial);
});

test('phase loss and switching back to training clear the mission-specific controls', async ({ page }) => {
  await page.goto('/?mission=phase-shift');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState(); state.lives = 1; state.ship.invulnerable = 0;
    state.asteroids = [{ id: 100, x: state.ship.x, y: state.ship.y,
      vx: 0, vy: 0, size: 3, angle: 0, spin: 0, layer: state.phase.layer }];
    api.setState(state); api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Связь между слоями потеряна' })).toBeVisible();
  await page.getByLabel('Миссия', { exact: true }).selectOption('first-flight');
  await expect(page.locator('#phase-control')).toBeHidden();
  await expect(page.getByTestId('objective')).toHaveText('Очистите одну волну');
});

test('phase briefing and HUD fit a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?mission=phase-shift');
  await expect(page.getByTestId('objective-progress')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#game')).toBeVisible();
  await expect(page.locator('#game')).toHaveAttribute('aria-label', /E — сменить слой/);
});


test('holding E across pause ignores repeat until release and a new press', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto('/?mission=phase-shift');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.keyboard.down('KeyE');
  await page.clock.runFor(100);
  await expect(page.getByTestId('objective')).toHaveText('Слой II · Очистите оба слоя');
  await page.keyboard.press('KeyP');
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  await page.keyboard.press('KeyP');
  await page.clock.runFor(1000);
  // Playwright marks another down for an already held key as repeat: true.
  await page.keyboard.down('KeyE');
  await page.clock.runFor(100);
  await expect(page.getByTestId('objective')).toHaveText('Слой II · Очистите оба слоя');
  await page.keyboard.up('KeyE');
  await page.keyboard.down('KeyE');
  await page.clock.runFor(50);
  await expect(page.getByTestId('objective')).toHaveText('Слой I · Очистите оба слоя');
  await page.keyboard.up('KeyE');
});


test('phase mission detour restores its layer and hides E in asteroid escape', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto('/?mission=phase-shift');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.keyboard.down('KeyE'); await page.clock.runFor(100); await page.keyboard.up('KeyE');
  const before = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await page.getByRole('button', { name: 'Сыграть наоборот', exact: true }).click();
  await expect(page.locator('#phase-control')).toBeHidden();
  await expect(page.getByTestId('objective')).toHaveText('Уклоняйтесь от выстрелов');
  await page.getByRole('button', { name: 'Вернуться к миссии', exact: true }).click();
  await expect(page.locator('#phase-control')).toBeVisible();
  await expect(page.getByTestId('objective')).toHaveText('Слой II · Очистите оба слоя');
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(before);
});
