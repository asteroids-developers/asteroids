import { test, expect } from '@playwright/test';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const stateOf = page => page.evaluate(() => window.__ASTEROIDS_TEST__.getState());

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
});

test('a detour from a live flight preserves the mission and restores its controls', async ({ page }) => {
  await page.goto('/');
  const health = page.getByRole('meter', { name: 'ЗДОРОВЬЕ' });
  await expect(health).toBeVisible();
  await button(page, 'Начать полёт').click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const flight = api.getState();
    const target = flight.asteroids[0];
    flight.bullets.push({ id: flight.nextId++, x: target.x, y: target.y, vx: 0, vy: 0, ttl: 1 });
    api.setState(flight);
    api.advance();
  });
  await page.keyboard.down('KeyW');
  await page.clock.runFor(300);
  const flight = await stateOf(page);
  expect(flight.score).toBeGreaterThan(0);
  expect(flight.ship.vy).toBeLessThan(0);
  await button(page, 'Сыграть наоборот').click();
  await expect(health).toBeHidden();
  await page.keyboard.up('KeyW');
  await page.clock.runFor(500);
  const briefing = await stateOf(page);
  expect(briefing.settings.mode).toBe('asteroid-escape');
  expect(briefing.elapsed).toBe(0);

  await button(page, 'Начать').click();
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await page.keyboard.press('Space');
  await page.keyboard.down('ArrowDown');
  await page.keyboard.down('KeyD');
  await page.clock.runFor(240);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
  await page.keyboard.up('ArrowDown');
  await page.keyboard.up('KeyD');
  const moving = await stateOf(page);
  expect(moving.rock.y).toBeGreaterThan(briefing.rock.y);
  expect(moving.rock.x).toBeGreaterThan(briefing.rock.x);

  await page.keyboard.press('KeyP');
  await page.clock.runFor(2200);
  expect(await stateOf(page)).toEqual(moving);
  await button(page, 'Продолжить').click();
  await page.clock.runFor(1900);
  expect((await stateOf(page)).shots.length).toBeGreaterThan(0);
  await button(page, 'Вернуться к миссии').click();
  await expect(health).toBeVisible();
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  await page.clock.runFor(500);
  expect(await stateOf(page)).toEqual(flight);
  await button(page, 'Продолжить').click();
  await page.keyboard.down('Space');
  await page.clock.runFor(100);
  await page.keyboard.up('Space');
  expect((await stateOf(page)).bullets.length).toBeGreaterThan(0);
});

test('detours restore the selected mission briefing and a previously paused flight', async ({ page }) => {
  await page.goto('/?mission=barbie-dream-orbit');
  await button(page, 'Сыграть наоборот').click();
  await button(page, 'Вернуться к миссии').click();
  await expect(page.getByLabel('Миссия', { exact: true })).toHaveValue('barbie-dream-orbit');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'pink');
  await expect(page.getByRole('heading', { name: 'Готовы к вылету?' })).toBeVisible();
  await button(page, 'Начать полёт').click();
  await page.clock.runFor(200);
  await button(page, 'Пауза').click();
  const paused = await stateOf(page);
  await button(page, 'Сыграть наоборот').click();
  await button(page, 'Начать').click();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  await button(page, 'Вернуться к миссии').click();
  await expect(button(page, 'Продолжить')).toBeEnabled();
  await expect(page.getByTestId('objective')).toHaveText('Соберите 3 сердца-приглашения');
  await page.clock.runFor(100);
  expect(await stateOf(page)).toEqual(paused);
});

test('a hit and a timed victory offer replay and return to the original result', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Начать полёт').click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.asteroids = [];
    state.score = 250;
    api.setState(state);
    api.advance();
  });
  await expect(button(page, 'Повторить миссию')).toBeVisible();
  await expect(page.getByTestId('best-score')).toHaveText('250');
  await button(page, 'Сыграть наоборот').click();
  await expect(page.getByTestId('best-score')).toBeHidden();
  await button(page, 'Начать').click();
  const initial = await stateOf(page);
  await page.clock.runFor(5000);
  expect((await stateOf(page)).status).toBe('gameover');
  const lossTitle = await page.locator('#overlay-title').innerText();
  await button(page, 'Ещё раз').click();
  expect(await stateOf(page)).toEqual(initial);
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.elapsed = state.settings.durationSeconds - 0.01;
    api.setState(state);
    api.advance();
  });
  expect((await stateOf(page)).status).toBe('won');
  await expect(page.locator('#overlay-title')).not.toHaveText(lossTitle);
  await expect(button(page, 'Ещё раз')).toBeVisible();
  await button(page, 'Вернуться к миссии').click();
  await expect(page.getByRole('heading', { name: 'Миссия выполнена' })).toBeVisible();
  await expect(page.getByTestId('best-score')).toBeVisible();
  await expect(page.getByTestId('best-score')).toHaveText('250');
  await expect(button(page, 'Повторить миссию')).toBeEnabled();
  await expect(page.getByLabel('Миссия', { exact: true })).toBeEnabled();
});
