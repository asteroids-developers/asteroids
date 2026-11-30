import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://www.youtube.com/embed/**', route => route.fulfill({ contentType: 'text/html', body: '' }));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  page.__gameErrors = errors;
});

test.afterEach(async ({ page }) => {
  expect(page.__gameErrors).toEqual([]);
});

test('start screen explains controls and starts a flight', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Готовы к вылету?' })).toBeVisible();
  await expect(page.getByText('Поворот', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(page.getByTestId('game-status')).toHaveText('Полёт идёт');
  await expect(page.getByTestId('lives')).toHaveText('3');
  await expect(page.getByRole('button', { name: 'Начать полёт', exact: true })).toBeHidden();
});

test('keyboard thrust and firing update the game state', async ({ page }) => {
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getState().ship.vy)).toBeLessThan(-10);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('Space');
  await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getState().bullets.length)).toBeGreaterThan(0);
  await page.keyboard.up('Space');
});

test('keyboard scheme is the default and turns the ship', async ({ page }) => {
  await expect(page.getByLabel('Схема')).toHaveValue('keys');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.keyboard.down('ArrowRight');
  await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getState().ship.angle)).toBeGreaterThan(-1.4);
  await page.keyboard.up('ArrowRight');
});

test('cursor scheme aims the ship at the pointer and ignores the turn keys', async ({ page }) => {
  await page.getByLabel('Схема').selectOption('pointer');
  await expect(page.locator('#turn-pointer')).toBeVisible();
  await expect(page.locator('#turn-keys')).toBeHidden();
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  const canvas = page.locator('#game');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5);
  await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getState().ship.angle)).toBeCloseTo(0, 1);
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.keyboard.up('ArrowRight');
  expect(Math.abs(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().ship.angle))).toBeLessThan(0.01);
});

test('the pointer aim keeps up with the field after a scroll', async ({ page }) => {
  await page.getByLabel('Схема').selectOption('pointer');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  const box = await page.locator('#game').boundingBox();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5);
  const angle = () => page.evaluate(() => window.__ASTEROIDS_TEST__.getState().ship.angle);
  await expect.poll(angle).toBeCloseTo(0, 1);
  // The cursor stays put, but the field slides under it.
  await page.mouse.wheel(0, 120);
  await expect.poll(angle).toBeGreaterThan(0.15);
});

test('leaving the window releases the pointer aim', async ({ page }) => {
  await page.getByLabel('Схема').selectOption('pointer');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  const box = await page.locator('#game').boundingBox();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5);
  const angle = () => page.evaluate(() => window.__ASTEROIDS_TEST__.getState().ship.angle);
  const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect.poll(angle).toBeCloseTo(0, 1);
  const before = await angle();
  // A moving ship would drift off a stale aim line; a released pointer keeps the heading.
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.ship.vy = 160;
    api.setState(state);
    // Walking out of the window ends without a final pointermove, only a boundary event.
    document.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: null }));
  });
  await settle();
  expect(Math.abs((await angle()) - before)).toBeLessThan(0.01);
  // A pointer that is inside the page but outside the field is ignored as well.
  await page.mouse.move(box.x + box.width * 0.8, 5);
  await settle();
  expect(Math.abs((await angle()) - before)).toBeLessThan(0.01);
});

test('pause freezes the simulation and resumes through the button', async ({ page }) => {
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.keyboard.press('KeyP');
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  const before = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().elapsed);
  // Wait for browser frames, not an arbitrary wall-clock delay.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().elapsed)).toBe(before);
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await expect(page.getByTestId('game-status')).toHaveText('Полёт идёт');
});

test('a reproducible hit updates score in the DOM', async ({ page }) => {
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.asteroids = [
      { id: 100, x: 100, y: 100, vx: 0, vy: 0, size: 1, angle: 0, spin: 0 },
      { id: 101, x: 800, y: 500, vx: 0, vy: 0, size: 3, angle: 0, spin: 0 },
    ];
    state.bullets = [{ id: 102, x: 100, y: 100, vx: 0, vy: 0, ttl: 1 }];
    state.nextId = 103;
    api.setState(state);
    api.advance();
  });
  await expect(page.getByTestId('score')).toHaveText('100');
});

async function flyThroughMedkit(page) {
  const initialCount = await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    const [medkit] = state.medkits.items;
    Object.assign(state.ship, { x: medkit.x, y: medkit.y + 64, vx: 0, vy: 0, angle: -Math.PI / 2 });
    api.setState(state);
    return state.medkits.items.length;
  });
  await page.keyboard.down('ArrowUp');
  try {
    await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getState().medkits.items.length)).toBe(initialCount - 1);
  } finally {
    await page.keyboard.up('ArrowUp');
  }
}

test('asteroid damage and picking up a medkit update the health display', async ({ page }) => {
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  const health = page.getByTestId('health');
  const healthMeter = page.getByRole('meter', { name: 'ЗДОРОВЬЕ' });
  await expect(healthMeter).toBeVisible();
  await expect(health).toHaveText('3/3');
  await expect(healthMeter).toHaveJSProperty('value', 3);
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.asteroids = [{ id: 100, x: state.ship.x, y: state.ship.y, vx: 0, vy: 0, size: 3, angle: 0, spin: 0 }];
    api.setState(state);
    api.advance();
  });
  await expect(health).toHaveText('2/3');
  await expect(healthMeter).toHaveJSProperty('value', 2);
  await expect(page.getByTestId('lives')).toHaveText('3');

  await flyThroughMedkit(page);
  await expect(health).toHaveText('3/3');
  await expect(healthMeter).toHaveJSProperty('value', 3);
});

test('a medkit disappears when the ship flies through it at full health', async ({ page }) => {
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await flyThroughMedkit(page);
  await expect(page.getByRole('meter', { name: 'ЗДОРОВЬЕ' })).toHaveJSProperty('value', 3);
});

test('game over and restart reset score, lives, health and asteroid count', async ({ page }) => {
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.lives = 1;
    state.score = 250;
    state.ship.health = 1;
    state.ship.invulnerable = 0;
    state.asteroids = [{ id: 100, x: state.ship.x, y: state.ship.y, vx: 0, vy: 0, size: 3, angle: 0, spin: 0 }];
    api.setState(state);
    api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Полёт завершён' })).toBeVisible();
  await expect(page.getByTestId('lives')).toHaveText('0');
  await expect(page.getByTestId('health')).toHaveText('0/3');
  const healthMeter = page.getByRole('meter', { name: 'ЗДОРОВЬЕ' });
  await expect(healthMeter).toHaveJSProperty('value', 0);
  await page.getByRole('button', { name: 'Начать заново', exact: true }).click();
  await expect(page.getByTestId('score')).toHaveText('0');
  await expect(page.getByTestId('lives')).toHaveText('3');
  await expect(page.getByTestId('health')).toHaveText('3/3');
  await expect(healthMeter).toHaveJSProperty('value', 3);
  await expect(page.getByTestId('field-value')).toHaveText('3');
});

test('layout stays within a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.getByRole('meter', { name: 'ЗДОРОВЬЕ' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Начать полёт', exact: true })).toBeVisible();
});

test('the flight status fits next to the health HUD at the desktop breakpoint', async ({ page }) => {
  await page.setViewportSize({ width: 761, height: 800 });
  const status = page.getByTestId('game-status');
  await expect(status).toHaveText('Ожидание старта');
  const { textRight, panelRight } = await status.evaluate(element => {
    const text = document.createRange();
    text.selectNodeContents(element);
    return {
      textRight: text.getBoundingClientRect().right,
      panelRight: element.closest('.flight-panel').getBoundingClientRect().right,
    };
  });
  expect(textRight).toBeLessThanOrEqual(panelRight);
});
