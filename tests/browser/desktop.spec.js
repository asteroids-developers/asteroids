import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto('/?mission=desktop-chaos');
});

test('OrbitOS explains its objective, accepts normal controls and pauses its simulation', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'OrbitOS 95: не отвечает', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'desktop');
  await expect(page.getByTestId('objective')).toHaveText('Закройте 12 окон · цельтесь в ×');
  await expect(page.locator('#desktop-control')).toBeVisible();
  await page.locator('#start').click();
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down('Space');
  await page.clock.runFor(300);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('Space');
  const moved = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  expect(moved.ship.vy).toBeLessThan(-10);
  expect(moved.bullets.length).toBeGreaterThan(0);
  await page.keyboard.down('Shift');
  await page.clock.runFor(40);
  await page.keyboard.up('Shift');
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().desktop.shortcutCooldown)).toBeGreaterThan(5);
  await page.keyboard.press('KeyP');
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  const elapsed = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().elapsed);
  await page.clock.runFor(1500);
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().elapsed)).toBe(elapsed);
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await expect(page.getByTestId('game-status')).toHaveText('Полёт идёт');
});

test('OrbitOS reaches its task-manager boss, wins and restarts without stale process state', async ({ page }) => {
  await page.locator('#start').click();
  const initial = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    let state = api.getState();
    state.desktop.closed = 12;
    state.ship.invulnerable = 10;
    api.setState(state); api.advance();
    state = api.getState();
    state.desktop.boss.health = 1;
    state.bullets = [{ id: state.nextId++, x: state.desktop.boss.x + 90, y: state.desktop.boss.y + 52,
      vx: 0, vy: 0, ttl: 1 }];
    api.setState(state);
  });
  await expect(page.getByTestId('objective')).toHaveText('Завершите asteroids.exe · цельтесь в кнопку');
  await page.evaluate(() => window.__ASTEROIDS_TEST__.advance());
  await expect(page.getByRole('heading', { name: 'Теперь можно выключить космос' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Миссия' })).toBeEnabled();
  await page.getByRole('button', { name: 'Повторить миссию', exact: true }).click();
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(initial);
  await expect(page.getByTestId('objective-progress')).toHaveText('0 / 12 · 120 с');
});

test('OrbitOS loses on timeout; mission switching restores the original UI on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#start').click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState(); state.elapsed = 119.99;
    api.setState(state); api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Космос столкнулся с проблемой' })).toBeVisible();
  await expect(page.locator('#overlay-copy')).toContainText('Время на перезагрузку вышло');
  await page.getByRole('combobox', { name: 'Миссия' }).selectOption('first-flight');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'classic');
  await expect(page.locator('#desktop-hud')).toBeHidden();
  await expect(page.locator('#desktop-control')).toBeHidden();
  await expect(page.getByTestId('objective')).toHaveText('Очистите одну волну');
});

test('switching to asteroid escape hides desktop controls and preserves the suspended desktop flight', async ({ page }) => {
  await page.locator('#start').click();
  const before = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await page.getByRole('button', { name: 'Сыграть наоборот', exact: true }).click();
  await expect(page.locator('#desktop-hud')).toBeHidden();
  await expect(page.locator('#desktop-control')).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'classic');
  await expect(page.getByTestId('objective')).toHaveText('Уклоняйтесь от выстрелов');
  await page.getByRole('button', { name: 'Вернуться к миссии', exact: true }).click();
  await expect(page.locator('#desktop-hud')).toBeVisible();
  await expect(page.locator('#desktop-control')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'desktop');
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(before);
});

test('OrbitOS shots stay visible above the taskbar at the bottom of the active arena', async ({ page }) => {
  await page.locator('#start').click();
  for (const y of [595, 620]) {
    await page.evaluate(y => {
      const api = window.__ASTEROIDS_TEST__;
      const state = api.getState();
      state.ship = { ...state.ship, x: 300, y, angle: 0, vx: 0, vy: 0, cooldown: 0 };
      state.asteroids = [];
      state.bullets = [];
      state.spawnCountdown = 100;
      api.setState(state);
    }, y);
    await page.keyboard.down('Space');
    await page.clock.runFor(60);
    await page.keyboard.up('Space');
    const shot = await page.evaluate(() => {
      const state = window.__ASTEROIDS_TEST__.getState();
      const shot = state.bullets[0];
      if (!shot) return null;
      const canvas = document.querySelector('#game');
      const scale = canvas.width / 960;
      return { x: shot.x, y: shot.y, color: [...canvas.getContext('2d').getImageData(
        Math.round(shot.x * scale), Math.round(shot.y * scale), 1, 1).data] };
    });
    expect(shot).not.toBeNull();
    expect(shot.x).toBeGreaterThan(319);
    expect(shot.y).toBe(y);
    expect(shot.color).toEqual([255, 246, 164, 255]);
  }
});
