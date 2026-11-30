import { test, expect } from '@playwright/test';

const readState = page => page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
const hud = page => page.getByTestId('time-hud');
async function start(page) {
  await page.goto('/?mission=time-waits');
  await expect(page.getByLabel('Миссия', { exact: true })).toHaveValue('time-waits');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
}

test('tactical HUD follows held controls and P freezes every clock', async ({ page }) => {
  await start(page);
  await expect(hud(page)).toHaveText('ВРЕМЯ ×0,08 только поворот');
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await readState(page)).ship.angle).toBeGreaterThan(-1.4);
  await expect(hud(page)).toContainText('×0,08');
  await page.keyboard.up('KeyD');
  for (const key of ['KeyW', 'Space']) {
    await page.keyboard.down(key);
    await expect(hud(page)).toHaveText('ВРЕМЯ ×1 тяга/огонь');
    await page.keyboard.up(key);
    await expect(hud(page)).toContainText('×0,08');
  }
  await page.keyboard.down('Space');
  await expect(hud(page)).toContainText('×1');
  await page.keyboard.press('KeyP');
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  const paused = await readState(page);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await readState(page)).toEqual(paused);
  await page.keyboard.up('Space');
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await expect(hud(page)).toContainText('×0,08');
});

test('focus loss pauses and clears held fire before returning', async ({ page }) => {
  await start(page);
  await page.keyboard.down('Space');
  await expect(hud(page)).toContainText('×1');
  // A window blur exercises the browser event path without editing the simulation.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  await page.keyboard.up('Space');
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await expect(hud(page)).toContainText('×0,08');
});

test('a complete keyboard-only tactical flight wins and restarts without state injection', async ({ page }) => {
  test.setTimeout(60000);
  await page.clock.install();
  await page.goto('/?mission=time-waits');
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  const held = new Set();
  const delta = (value, size) => ((value + size / 2) % size + size) % size - size / 2;
  let state = await readState(page);
  for (let frame = 0; frame < 1800 && state.status === 'playing'; frame++) {
    const target = state.asteroids.map(rock => {
      const dx = delta(rock.x - state.ship.x, 960), dy = delta(rock.y - state.ship.y, 640);
      const travel = Math.hypot(dx, dy) / 550;
      return { x: dx + rock.vx * travel, y: dy + rock.vy * travel, distance: Math.hypot(dx, dy) };
    }).sort((a, b) => a.distance - b.distance)[0];
    const error = delta(Math.atan2(target.y, target.x) - state.ship.angle, Math.PI * 2);
    const next = new Set([error < -0.03 ? 'KeyA' : error > 0.03 ? 'KeyD' : null, Math.abs(error) < 0.12 ? 'Space' : null].filter(Boolean));
    for (const key of held) if (!next.has(key)) await page.keyboard.up(key);
    for (const key of next) if (!held.has(key)) await page.keyboard.down(key);
    held.clear();
    for (const key of next) held.add(key);
    await page.clock.runFor(17);
    state = await readState(page);
  }
  for (const key of held) await page.keyboard.up(key);
  expect(state.status).toBe('won');
  expect(state.destroyed).toBe(21);
  expect(state.lives).toBeGreaterThan(0);
  await expect(page.getByRole('heading', { name: 'Миссия выполнена', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Повторить миссию', exact: true }).click();
  await expect(hud(page)).toContainText('×0,08');
  await expect(page.getByTestId('objective-progress')).toHaveText('Попадания: 0 / 21');
  await expect(page.getByTestId('lives')).toHaveText('3');
  await expect(page.getByTestId('score')).toHaveText('0');
});

test('mission selection clears the tactical display and fits 390 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?mission=time-waits');
  await expect(hud(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByLabel('Миссия', { exact: true }).selectOption('first-flight');
  await expect(hud(page)).toBeHidden();
  expect(Object.hasOwn(await readState(page), 'timeScale')).toBe(false);
});


test('switching to asteroid escape hides tactical pace and returning restores it', async ({ page }) => {
  await page.goto('/?mission=time-waits');
  await expect(hud(page)).toBeVisible();
  await page.getByRole('button', { name: 'Сыграть наоборот', exact: true }).click();
  await expect(hud(page)).toBeHidden();
  expect((await readState(page)).settings.mode).toBe('asteroid-escape');
  expect(Object.hasOwn(await readState(page), 'timeScale')).toBe(false);
  await page.getByRole('button', { name: 'Вернуться к миссии', exact: true }).click();
  await expect(hud(page)).toContainText('×0,08');
  expect((await readState(page)).settings.mode).toBe('tactical-clear');
});
