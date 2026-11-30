import { test, expect } from '@playwright/test';

test('tow mission captures once per E press, pauses, breaks a stretched tether and restarts after delivery', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto('/?mission=space-tow');
  await expect(page.getByRole('heading', { name: 'Космический эвакуатор', exact: true })).toBeVisible();
  await expect(page.locator('#tow-control')).toBeVisible();
  await expect(page.locator('#mission-description')).toContainText('80 px/с');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  const initial = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, s = api.getState();
    s.ship.x = 800; s.ship.y = 160; s.asteroids = [];
    api.setState(s);
  });
  await page.keyboard.down('KeyE'); await page.clock.runFor(100);
  await expect(page.locator('#tow-cargo-status')).toContainText('На тросе: №1');
  const attached = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().tow.tetherId);
  await page.clock.runFor(100);
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().tow.tetherId)).toBe(attached);
  await page.keyboard.press('KeyP');
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  const paused = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await page.clock.runFor(1500);
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(paused);
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await page.clock.runFor(50);
  // Repeating the still-held E after pause must not release the tether.
  await page.keyboard.down('KeyE');
  await page.clock.runFor(50);
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().tow.tetherId)).toBe(attached);
  await page.keyboard.up('KeyE');
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, s = api.getState(); s.ship.x = 400;
    api.setState(s); api.advance();
  });
  await expect(page.locator('#tow-message')).toContainText('Трос сорвался');
  await expect(page.locator('#tow-cargo-status')).toContainText('Трос свободен');
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, s = api.getState();
    s.tow.cargo.forEach(c => { c.x = 160; c.y = 320; c.vx = c.vy = 0; });
    api.setState(s); api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Груз дома' })).toBeVisible();
  await expect(page.getByTestId('score')).toHaveText('900');
  await expect(page.getByTestId('objective-progress')).toContainText('Доставлено 3 / 3');
  await page.getByRole('button', { name: 'Повторить миссию', exact: true }).click();
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(initial);
});

test('cargo destruction loses the mission and switching to training hides towing UI', async ({ page }) => {
  await page.goto('/?mission=space-tow');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, s = api.getState(), c = s.tow.cargo[0];
    c.hp = 1; c.invulnerable = 0;
    s.asteroids = [{ id: 100, x: c.x, y: c.y, vx: 0, vy: 0, size: 3, angle: 0, spin: 0 }];
    api.setState(s); api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Эвакуация прервана' })).toBeVisible();
  await expect(page.locator('#overlay-copy')).toContainText('Капсула уничтожена');
  await page.getByLabel('Миссия', { exact: true }).selectOption('first-flight');
  await expect(page.locator('#tow-control')).toBeHidden();
  await expect(page.locator('#tow-hud')).toBeHidden();
  await expect(page.getByTestId('objective')).toHaveText('Очистите одну волну');
});

test('towing HUD fits 390px and a corner tether stays on the field edges', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?mission=space-tow');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(page.locator('#tow-cargo-health')).toHaveText('№1: 3/3 HP · №2: 3/3 HP · №3: 3/3 HP');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, s = api.getState();
    s.ship.x = 5; s.ship.y = 5; s.asteroids = [];
    s.tow.cargo = [{ ...s.tow.cargo[0], x: 955, y: 635 }];
    s.tow.tetherId = s.tow.cargo[0].id;
    api.setState(s);
  });
  await page.clock.runFor(50);
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().tow.tetherId)).not.toBeNull();
  // The short corner connection must not paint a diagonal through the centre.
  const centre = await page.locator('#game').evaluate(canvas => {
    const scale = canvas.width / 960;
    return [...canvas.getContext('2d').getImageData(480 * scale, 300 * scale, 1, 1).data];
  });
  expect(centre.slice(0, 3).every(channel => channel < 80)).toBe(true);
});


test('an asteroid-escape detour preserves cargo and restores the towing controls', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto('/?mission=space-tow');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.clock.runFor(100);
  const before = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
  await page.getByRole('button', { name: 'Сыграть наоборот', exact: true }).click();
  await expect(page.locator('#tow-control')).toBeHidden();
  await expect(page.locator('#tow-hud')).toBeHidden();
  await expect(page.getByTestId('objective')).toHaveText('Уклоняйтесь от выстрелов');
  await page.getByRole('button', { name: 'Вернуться к миссии', exact: true }).click();
  await expect(page.locator('#tow-control')).toBeVisible();
  await expect(page.locator('#tow-hud')).toBeVisible();
  await expect(page.getByTestId('objective')).toHaveText('Доставьте 3 капсулы в док');
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState())).toEqual(before);
});


test('tow HUD distinguishes 80.4 from the inclusive 80 delivery limit', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto('/?mission=space-tow');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, s = api.getState();
    s.asteroids = [];
    const c = s.tow.cargo[0]; c.x = 160; c.y = 320; c.vx = 80.4; c.vy = 0;
    s.tow.tetherId = c.id;
    api.setState(s);
  });
  await expect(page.locator('#tow-cargo-status')).toContainText('80,4 px/с · Слишком быстро');
  await page.evaluate(() => window.__ASTEROIDS_TEST__.advance());
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().tow.deliveredIds.length)).toBe(0);
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, s = api.getState();
    s.tow.cargo[0].vx = 80; api.setState(s);
  });
  await expect(page.locator('#tow-cargo-status')).toContainText('80,0 px/с · Скорость для дока');
  await page.evaluate(() => window.__ASTEROIDS_TEST__.advance());
  expect(await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().tow.deliveredIds.length)).toBe(1);
});
