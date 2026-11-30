import { test, expect } from '@playwright/test';

const storageKey = 'asteroids.shipSkin';

async function canvasImage(page, selector) {
  // Let the renderer consume the selection before comparing actual pixels.
  return page.evaluate(selector => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      resolve(document.querySelector(selector).toDataURL());
    }));
  }), selector);
}

test.beforeEach(async ({ page }) => {
  page.__skinErrors = [];
  page.on('pageerror', error => page.__skinErrors.push(error.message));
});

test.afterEach(async ({ page }) => {
  expect(page.__skinErrors).toEqual([]);
});

test('every skin changes the real ship without changing a paused flight', async ({ page }) => {
  await page.goto('/');
  const picker = page.getByLabel('Скин корабля', { exact: true });
  await expect(picker).toHaveValue('mission');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.keyboard.press('KeyP');
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.ship.invulnerable = 0;
    state.score = 250;
    state.lives = 2;
    api.setState(state);
  });
  const before = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  const gameImages = new Set();
  const previewImages = new Set();
  for (const skin of ['mission', 'polaris', 'phoenix', 'orchid']) {
    await picker.selectOption(skin);
    gameImages.add(await canvasImage(page, '#game'));
    previewImages.add(await canvasImage(page, '#ship-preview'));
    await expect(page.getByTestId('game-status')).toHaveText('Пауза');
    expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(before);
  }
  expect(gameImages.size).toBe(4);
  expect(previewImages.size).toBe(4);
});

test('skin selection survives reload, mission changes and a restarted flight', async ({ page }) => {
  await page.goto('/');
  const picker = page.getByLabel('Скин корабля', { exact: true });
  await picker.selectOption('phoenix');
  expect(await page.evaluate(key => localStorage.getItem(key), storageKey)).toBe('phoenix');
  await page.reload();
  await expect(picker).toHaveValue('phoenix');
  await page.getByLabel('Миссия', { exact: true }).selectOption('rock-garden');
  await expect(picker).toHaveValue('phoenix');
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
  await expect(page.getByRole('heading', { name: 'Полёт завершён', exact: true })).toBeVisible();
  await expect(picker).toHaveValue('phoenix');
  await page.getByRole('button', { name: 'Начать заново', exact: true }).click();
  await expect(picker).toHaveValue('phoenix');
  await expect(page.getByTestId('lives')).toHaveText('3');
});

test('an unknown saved skin falls back to the mission appearance', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, 'removed-skin'), storageKey);
  await page.goto('/');
  await expect(page.getByLabel('Скин корабля', { exact: true })).toHaveValue('mission');
  await expect(page.getByRole('heading', { name: 'Готовы к вылету?', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(page.getByTestId('game-status')).toHaveText('Полёт идёт');
});

test('blocked storage access still permits choosing a skin and playing', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new DOMException('Storage blocked', 'SecurityError'); },
    });
  });
  await page.goto('/');
  const picker = page.getByLabel('Скин корабля', { exact: true });
  await expect(picker).toHaveValue('mission');
  const before = await canvasImage(page, '#ship-preview');
  await picker.selectOption('polaris');
  await expect(picker).toHaveValue('polaris');
  expect(await canvasImage(page, '#ship-preview')).not.toBe(before);
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(page.getByTestId('game-status')).toHaveText('Полёт идёт');
});

test('a failed storage write does not undo the selected skin', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Storage full', 'QuotaExceededError'); };
  });
  await page.goto('/');
  const before = await canvasImage(page, '#ship-preview');
  await page.getByLabel('Скин корабля', { exact: true }).selectOption('orchid');
  await expect(page.getByLabel('Скин корабля', { exact: true })).toHaveValue('orchid');
  expect(await canvasImage(page, '#ship-preview')).not.toBe(before);
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(page.getByTestId('game-status')).toHaveText('Полёт идёт');
});

test('focusing the skin picker pauses the flight and resume returns control', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.ship = { ...state.ship, x: 480, y: 320, vx: 0, vy: 0, angle: 0 };
    state.asteroids = [{ id: 100, x: 100, y: 100, vx: 0, vy: 0, size: 3, angle: 0, spin: 0 }];
    api.setState(state);
  });
  await page.keyboard.down('KeyW');
  await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getState().ship.vx)).toBeGreaterThan(10);
  const picker = page.getByLabel('Скин корабля', { exact: true });
  await picker.focus();
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  const paused = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await picker.selectOption('polaris');
  await expect(picker).toHaveValue('polaris');
  await expect(picker).toBeFocused();
  await page.keyboard.press('KeyD');
  await page.keyboard.press('KeyP');
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(paused);
  await page.keyboard.up('KeyW');

  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await expect(page.getByTestId('game-status')).toHaveText('Полёт идёт');
  await expect(page.locator('#game')).toBeFocused();
  await page.keyboard.down('KeyW');
  await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getState().ship.vx)).toBeGreaterThan(paused.ship.vx + 10);
  await page.keyboard.up('KeyW');
});

test('the default preview follows the mission theme', async ({ page }) => {
  await page.goto('/');
  const classic = await canvasImage(page, '#ship-preview');
  await page.getByLabel('Миссия', { exact: true }).selectOption('barbie-dream-orbit');
  await expect(page.getByLabel('Скин корабля', { exact: true })).toHaveValue('mission');
  expect(await canvasImage(page, '#ship-preview')).not.toBe(classic);
  await page.getByLabel('Миссия', { exact: true }).selectOption('first-flight');
  expect(await canvasImage(page, '#ship-preview')).toBe(classic);
});

test('the hangar remains usable in a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const picker = page.getByLabel('Скин корабля', { exact: true });
  await picker.scrollIntoViewIfNeeded();
  await expect(picker).toBeVisible();
  await expect(page.getByLabel('Предпросмотр корабля', { exact: true })).toBeVisible();
  await picker.selectOption('orchid');
  await expect(picker).toHaveValue('orchid');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});


test('hangar is hidden while playing as an asteroid and restored on return', async ({ page }) => {
  await page.goto('/');
  const picker = page.getByLabel('Скин корабля', { exact: true });
  await picker.selectOption('orchid');
  await page.getByRole('button', { name: 'Сыграть наоборот', exact: true }).click();
  await expect(picker).toBeHidden();
  await page.getByRole('button', { name: 'Вернуться к миссии', exact: true }).click();
  await expect(picker).toBeVisible();
  await expect(picker).toHaveValue('orchid');
});
