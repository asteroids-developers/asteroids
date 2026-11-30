import { test, expect } from '@playwright/test';
import { GRAVITY } from '../../src/game/gravity.js';

test.beforeEach(async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.__gravityErrors = errors;
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto('/?mission=gravity-slingshot');
});

test.afterEach(async ({ page }) => {
  expect(page.__gravityErrors).toEqual([]);
});

test('gravity mission shows its briefing, warning, surge and pauses the cycle', async ({ page }, testInfo) => {
  await expect(page.getByRole('heading', { name: 'Гравитационная праща', exact: true })).toBeVisible();
  await expect(page.getByTestId('objective')).toHaveText('Выживите у чёрной дыры · 60 с');
  await expect(page.locator('#gravity-hud')).toBeVisible();
  await expect(page.locator('#rally-hud')).toBeHidden();
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, state = api.getState();
    state.elapsed = 12.99; state.ship.invulnerable = 100;
    api.setState(state); api.advance();
  });
  await expect(page.locator('#gravity-hud')).toHaveAttribute('data-phase', 'warning');
  await expect(page.locator('#gravity-status')).toHaveText('ВНИМАНИЕ · ВСПЛЕСК ЧЕРЕЗ 2 с');
  await page.keyboard.press('KeyP');
  const paused = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await page.clock.runFor(2500);
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(paused);
  await expect(page.locator('#gravity-hud')).toHaveAttribute('data-phase', 'warning');
  await page.screenshot({ path: testInfo.outputPath('gravity-warning.png'), fullPage: true });
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, state = api.getState();
    state.elapsed = 14.99; api.setState(state); api.advance();
  });
  await expect(page.locator('#gravity-hud')).toHaveAttribute('data-phase', 'surge');
  await expect(page.locator('#gravity-status')).toHaveText('ВСПЛЕСК · ПРИТЯЖЕНИЕ ×1,8');
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, state = api.getState();
    state.elapsed = 17.99; api.setState(state); api.advance();
  });
  await expect(page.locator('#gravity-hud')).toHaveAttribute('data-phase', 'calm');
});

test('core absorption, damage, victory and replay update the interface', async ({ page }) => {
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  const initial = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await page.evaluate(core => {
    const api = window.__ASTEROIDS_TEST__, state = api.getState();
    state.asteroids = [{ id: 100, x: core.x, y: core.y, vx: 0, vy: 0, size: 3, angle: 0, spin: 0 }];
    state.bullets = [{ id: 101, x: core.x, y: core.y, vx: 0, vy: 0, ttl: 1 }];
    state.ship.x = core.x; state.ship.y = core.y;
    api.setState(state); api.advance();
  }, GRAVITY);
  await expect(page.locator('#gravity-absorbed')).toHaveText('1');
  await expect(page.getByTestId('score')).toHaveText('0');
  await expect(page.getByTestId('lives')).toHaveText('2');
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().bullets)).toHaveLength(0);
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, state = api.getState();
    state.elapsed = 59.99; state.ship.invulnerable = 10;
    api.setState(state); api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Миссия выполнена', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Повторить миссию', exact: true }).click();
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(initial);
  await expect(page.locator('#gravity-absorbed')).toHaveText('0');
  await expect(page.locator('#gravity-status')).toHaveText('ДО ВСПЛЕСКА · 15 с');
});

test('fatal core contact displays defeat and changing missions removes gravity', async ({ page }) => {
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(core => {
    const api = window.__ASTEROIDS_TEST__, state = api.getState();
    state.lives = 1; state.elapsed = 59.99;
    state.ship.x = core.x; state.ship.y = core.y;
    api.setState(state); api.advance();
  }, GRAVITY);
  await expect(page.getByRole('heading', { name: 'Полёт завершён', exact: true })).toBeVisible();
  await page.getByLabel('Миссия', { exact: true }).selectOption('first-flight');
  await expect(page.locator('#gravity-hud')).toBeHidden();
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().gravity)).toBeUndefined();
  await expect(page.getByTestId('objective')).toHaveText('Очистите одну волну');
});

test('gravity HUD fits a narrow screen', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('#gravity-hud')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Начать полёт', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('gravity-mobile.png'), fullPage: true });
});
