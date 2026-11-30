import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  page.__errors = [];
  page.on('pageerror', error => page.__errors.push(error.message));
  await page.goto('/?mission=orbit-rave');
});

test.afterEach(async ({ page }) => expect(page.__errors).toEqual([]));

test('rave briefing, real keyboard rhythm and sound control work together', async ({ page }) => {
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'rave');
  await expect(page.locator('#mission-title')).toHaveText('Последний дроп');
  expect((await page.evaluate(() => window.__ASTEROIDS_TEST__.getAudioState())).contextState).toBe('uninitialized');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getAudioState().contextState)).toBe('running');
  expect(await page.locator('#oiia-track').evaluate(track => track.paused)).toBe(true);
  await page.locator('#game').focus();
  await page.clock.runFor(64);
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().elapsed)).toBeGreaterThan(0);
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__;
    const state = api.getState();
    state.elapsed = 0.47;
    state.rave.fireHeld = false;
    api.setState(state);
  });
  await page.keyboard.down('Space');
  await page.clock.runFor(100);
  await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getState().rave.sync)).toBe(1);
  await page.keyboard.up('Space');
  await expect(page.locator('#rave-sync')).toHaveText('1 / 16');
  await page.getByRole('button', { name: 'Звук включён' }).click();
  await expect(page.getByRole('button', { name: 'Звук выключен' })).toHaveAttribute('aria-pressed', 'true');
  expect((await page.evaluate(() => window.__ASTEROIDS_TEST__.getAudioState())).muted).toBe(true);
  expect(await page.locator('#oiia-track').evaluate(track => track.paused)).toBe(true);
  await expect(page.locator('#game')).toBeFocused();
});

test('pause freezes beat, hazards and audio; resume and restart reset the mission', async ({ page }) => {
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.keyboard.press('KeyP');
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getAudioState().contextState)).toBe('suspended');
  expect(await page.locator('#oiia-track').evaluate(track => track.paused)).toBe(true);
  const before = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await page.clock.runFor(1000);
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(before);
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getAudioState().contextState)).toBe('running');
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, state = api.getState();
    state.lives = 1; state.ship.invulnerable = 0; state.rave.shields = 0;
    state.asteroids = [{ id: 900, x: state.ship.x, y: state.ship.y, vx: 0, vy: 0, size: 3, angle: 0, spin: 0 }];
    api.setState(state); api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Ритм ещё можно поймать' })).toBeVisible();
  await page.getByRole('button', { name: 'Начать заново', exact: true }).click();
  await expect(page.locator('#rave-sync')).toHaveText('0 / 16');
  await expect(page.locator('#rave-combo')).toHaveText('×0');
  await expect(page.getByTestId('lives')).toHaveText('3');
});

test('a charged final drop wins and returning to a classic mission removes rave UI', async ({ page }) => {
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, state = api.getState();
    state.elapsed = 47.99; state.rave.beat = 95; state.rave.sync = 16;
    state.rave.rings = []; state.asteroids = []; state.ship.invulnerable = 5;
    api.setState(state); api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Вы зажгли эту орбиту' })).toBeVisible();
  await expect(page.getByTestId('game-status')).toHaveText('Миссия выполнена');
  await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getAudioState().contextState)).toBe('suspended');
  await page.getByRole('combobox', { name: 'Миссия' }).selectOption('first-flight');
  await expect(page.locator('#rave-hud')).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'classic');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect.poll(() => page.locator('#oiia-track').evaluate(track => track.paused)).toBe(false);
  expect((await page.evaluate(() => window.__ASTEROIDS_TEST__.getAudioState())).contextState).toBe('suspended');
});

test('rave remains playable without Web Audio and fits a narrow screen', async ({ page }) => {
  await page.addInitScript(() => { window.AudioContext = undefined; window.webkitAudioContext = undefined; });
  await page.reload();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Световой ритм' })).toBeDisabled();
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(page.getByTestId('game-status')).toHaveText('Полёт идёт');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const releaseBeforeStep of [true, false]) {
  test(`a rhythm tap is preserved when keyup is ${releaseBeforeStep ? 'before' : 'after'} the simulation step`, async ({ page }) => {
    await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getAudioState().contextState)).toBe('running');
    await page.locator('#game').focus();
    await page.evaluate(() => {
      const api = window.__ASTEROIDS_TEST__, state = api.getState();
      state.elapsed = 0.480;
      api.setState(state);
    });
    await page.keyboard.down('Space');
    if (releaseBeforeStep) await page.keyboard.up('Space');
    await page.clock.runFor(100);
    if (!releaseBeforeStep) await page.keyboard.up('Space');
    const state = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
    expect(state.elapsed).toBeGreaterThan(0.480);
    expect(state.rave.sync).toBe(1);
    expect(state.bullets).toHaveLength(3);
  });
}

test('pausing discards an unprocessed tap instead of firing it after resume', async ({ page }) => {
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.keyboard.press('Space');
  await page.keyboard.press('KeyP');
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await page.clock.runFor(40);
  const state = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  expect(state.rave.sync).toBe(0);
  expect(state.bullets).toHaveLength(0);
});

test('an asteroid detour preserves the rave but never layers its soundtrack over OIIA', async ({ page }) => {
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.clock.runFor(200);
  const initial = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await page.getByRole('button', { name: 'Сыграть наоборот', exact: true }).click();
  await expect(page.locator('#rave-hud')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getAudioState().contextState)).toBe('suspended');
  await page.getByRole('button', { name: 'Начать', exact: true }).click();
  await expect.poll(() => page.locator('#oiia-track').evaluate(track => track.paused)).toBe(false);
  await page.getByRole('button', { name: 'Вернуться к миссии', exact: true }).click();
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(initial);
  expect(await page.locator('#oiia-track').evaluate(track => track.paused)).toBe(true);
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__ASTEROIDS_TEST__.getAudioState().contextState)).toBe('running');
  expect(await page.locator('#oiia-track').evaluate(track => track.paused)).toBe(true);
});
