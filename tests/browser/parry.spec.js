import { test, expect } from '@playwright/test';

async function openDuel(page) {
  // A fixed future pause avoids racing the runner's wall clock during load.
  await page.clock.install({ time: new Date('2026-11-30T12:00:00Z') });
  await page.goto('/?mission=return-to-sender');
  await page.clock.pauseAt(new Date('2026-11-30T12:01:00Z'));
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
}

const read = page => page.evaluate(() => window.__ASTEROIDS_TEST__.getState());

test('parry briefing, real keyboard window, cooldown, pause and old mission gun', async ({ page }) => {
  await openDuel(page);
  await expect(page.getByRole('heading', { name: 'Возврат отправителю', exact: true })).toBeVisible();
  await expect(page.locator('#fire-control')).toHaveText('Отражатель');
  await expect(page.getByTestId('parry-count')).toHaveText('Возвращено 0/2');
  await page.keyboard.down('Space');
  await page.clock.runFor(50);
  await expect(page.getByTestId('parry-status')).toContainText('Отражатель активен');
  expect((await read(page)).bullets).toHaveLength(0);
  await page.keyboard.press('KeyP');
  const paused = await read(page);
  await page.clock.runFor(1000);
  expect(await read(page)).toEqual(paused);
  // Pause clears held input; release the physical key before a fresh press.
  await page.keyboard.up('Space');
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await page.keyboard.down('Space');
  await page.clock.runFor(300);
  await expect(page.getByTestId('parry-status')).toContainText('Перезарядка');
  await page.clock.runFor(800);
  expect((await read(page)).parry.remaining).toBe(0);
  await expect(page.getByTestId('parry-status')).toContainText('Отпустите пробел');
  await page.keyboard.up('Space');
  await page.clock.runFor(40);
  await page.keyboard.down('Space');
  await page.clock.runFor(40);
  await expect(page.getByTestId('parry-status')).toContainText('Отражатель активен');
  await page.keyboard.up('Space');
  // A normal reload/mission selection restores the original gun and labels.
  await page.goto('/?mission=first-flight');
  await expect(page.locator('#fire-control')).toHaveText('Огонь');
  await expect(page.locator('#parry-hud')).toBeHidden();
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.keyboard.down('Space');
  await page.clock.runFor(80);
  expect((await read(page)).bullets.length).toBeGreaterThan(0);
});

test('full duel through keyboard only wins, shows 1/2, and restarts cleanly', async ({ page }) => {
  test.setTimeout(60000);
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await openDuel(page);
  let sawOne = false, down = false;
  // Read-only observation plus keyboard inputs: no setState, advance, injected
  // scene, invulnerability or progress edits anywhere in this gameplay proof.
  for (let i = 0; i < 1400; i++) {
    const state = await read(page);
    if (state.parry.returned === 1) {
      sawOne = true;
      await expect(page.getByTestId('parry-count')).toHaveText('Возвращено 1/2');
    }
    if (state.status !== 'playing') break;
    const close = state.enemyBullets.some(shot => {
      const dx = shot.x - state.ship.x, dy = shot.y - state.ship.y;
      return Math.hypot(dx, dy) < 67 && dx * shot.vx + dy * shot.vy < 0;
    });
    const fire = close && state.parry.cooldown < 1e-10 && !state.parry.held;
    if (fire && !down) { await page.keyboard.down('Space'); down = true; }
    else if (!fire && down) { await page.keyboard.up('Space'); down = false; }
    await page.clock.runFor(40);
  }
  if (down) await page.keyboard.up('Space');
  expect(sawOne).toBe(true);
  await expect(page.getByRole('heading', { name: 'Миссия выполнена', exact: true })).toBeVisible();
  await expect(page.getByTestId('parry-count')).toHaveText('Возвращено 2/2');
  await expect(page.getByTestId('score')).toHaveText('400');
  await page.getByRole('button', { name: 'Повторить миссию', exact: true }).click();
  const reset = await read(page);
  expect(reset.parry.returned).toBe(0); expect(reset.parry.reflected).toEqual([]);
  expect(reset.parry.cooldown).toBe(0); expect(reset.elapsed).toBe(0);
  await expect(page.getByTestId('lives')).toHaveText('3');
  expect(errors).toEqual([]);
});

test('duel briefing and HUD fit a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?mission=return-to-sender');
  await expect(page.locator('#fire-control')).toHaveText('Отражатель');
  await expect(page.getByTestId('parry-count')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('asteroid escape detour preserves the duel window and restores its HUD', async ({ page }) => {
  await openDuel(page);
  await page.keyboard.down('Space');
  await page.clock.runFor(50);
  await page.keyboard.up('Space');
  const flight = await read(page);
  expect(flight.parry.remaining).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Сыграть наоборот', exact: true }).click();
  await expect(page.locator('#parry-hud')).toBeHidden();
  await page.getByRole('button', { name: 'Начать', exact: true }).click();
  await page.clock.runFor(1000);
  await page.getByRole('button', { name: 'Вернуться к миссии', exact: true }).click();
  expect(await read(page)).toEqual(flight);
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  await expect(page.getByTestId('parry-status')).toContainText('Отражатель активен');
  await expect(page.locator('#fire-control')).toHaveText('Отражатель');
});
