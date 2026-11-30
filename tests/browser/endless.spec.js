import { test, expect } from '@playwright/test';

const getState = page => page.evaluate(() => window.__ASTEROIDS_TEST__.getState());
const skill = (page, key, rank) => page.locator(`[data-skill="${key}"][data-rank="${rank}"]`);
async function start(page) {
  await page.goto('/?mission=endless-ascension');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
}
async function summonBoss(page) {
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, s = api.getState();
    s.asteroids = []; api.setState(s); api.advance();
    for (let i = 0; i < 150; i++) api.advance();
  });
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.youtube.com/**', route => route.abort());
  await page.clock.install({ time: new Date('2026-11-30T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-11-30T00:00:01Z'));
});

test('tree purchases obey dependencies, pause the world, and plasma fires larger projectiles', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await start(page);
  await expect(page.locator('#skill-points')).toHaveText('3');
  await expect(skill(page, 'plasma', 2)).toBeDisabled();
  const before = await getState(page); await page.clock.runFor(500);
  expect(await getState(page)).toEqual(before);
  await skill(page, 'plasma', 1).click();
  await skill(page, 'regen', 1).click();
  await skill(page, 'shield', 1).click();
  await expect(page.locator('#skill-points')).toHaveText('0');
  await expect(skill(page, 'plasma', 2)).toBeDisabled();
  await page.getByRole('button', { name: 'В бой', exact: true }).click();
  await page.keyboard.down('Space'); await page.clock.runFor(100); await page.keyboard.up('Space');
  const firing = await getState(page); expect(firing.bullets.some(s => s.radius === 5.5 && s.damage === 2)).toBe(true);
  // A complete tap between simulation frames must activate the shield once.
  await page.keyboard.press('Shift'); await page.clock.runFor(40);
  expect((await getState(page)).endless.shieldTime).toBeGreaterThan(1);
  await expect(page.locator('#endless-shield')).toContainText('НЕУЯЗВИМОСТЬ');
  await page.keyboard.press('KeyT');
  const paused = await getState(page); await page.clock.runFor(2000);
  expect(await getState(page)).toEqual(paused);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.clock.runFor(50); expect((await getState(page)).elapsed).toBeGreaterThan(paused.elapsed);
  expect(errors).toEqual([]);
});

test('asteroids lead to a boss, shots defeat it, upgrades lead to a harder next wave', async ({ page }) => {
  await start(page); await page.getByRole('button', { name: 'В бой', exact: true }).click();
  await summonBoss(page);
  await expect(page.getByRole('progressbar', { name: 'Здоровье босса' })).toBeVisible();
  await expect(page.getByTestId('objective')).toContainText('стреляйте в ядро');
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, s = api.getState();
    s.bullets = Array.from({ length: s.endless.boss.hp }, () => ({ id: s.nextId++, x: s.endless.boss.x, y: s.endless.boss.y, vx: 0, vy: 0, ttl: 1 }));
    api.setState(s); api.advance();
    for (let i = 0; i < 120; i++) api.advance();
  });
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#skill-points')).toHaveText('5');
  await expect(page.getByTestId('score')).toHaveText('500');
  await skill(page, 'plasma', 1).click(); await skill(page, 'plasma', 2).click();
  await page.getByRole('button', { name: 'Начать волну 2', exact: true }).click();
  const state = await getState(page);
  expect(state.wave).toBe(2); expect(state.asteroids).toHaveLength(4);
  expect(state.endless.skills.plasma).toBe(2); expect(state.endless.phase).toBe('rocks');
  await expect(page.locator('#endless-wave')).toHaveText('02');
});

test('regeneration, armour, boss patterns and defeat are visible and replay resets the run', async ({ page }) => {
  await start(page); await skill(page, 'regen', 1).click(); await skill(page, 'shield', 1).click();
  await page.getByRole('button', { name: 'В бой', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, s = api.getState(); s.ship.health = 1; s.endless.regenClock = 11.99; api.setState(s); api.advance();
  });
  await expect(page.locator('#endless-health')).toHaveText('2 / 3');
  expect((await getState(page)).endless.effects.some(f => f.kind === 'heal')).toBe(true);
  await summonBoss(page);
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, s = api.getState(); s.endless.boss.attackIndex = 2; s.endless.boss.cooldown = 0; api.setState(s); api.advance();
  });
  await expect(page.locator('#boss-attack')).toHaveText('ОТОЙДИТЕ ОТ ЛИНИИ ЛУЧА');
  await page.keyboard.press('Shift'); await page.clock.runFor(120);
  expect((await getState(page)).endless.shieldTime).toBeGreaterThan(1);
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, s = api.getState();
    s.endless.projectiles.push({ x: s.ship.x, y: s.ship.y, vx: 0, vy: 0, ttl: 1, radius: 6 }); api.setState(s); api.advance();
  });
  await expect(page.locator('#endless-health')).toHaveText('2 / 3');
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, s = api.getState();
    s.ship.health = 1; s.ship.invulnerable = 0; s.lives = 1; s.endless.shieldTime = 0;
    s.endless.projectiles.push({ x: s.ship.x, y: s.ship.y, vx: 0, vy: 0, ttl: 1, radius: 6 }); api.setState(s); api.advance();
  });
  await expect(page.getByRole('heading', { name: 'Полёт завершён', exact: true })).toBeVisible();
  await expect(page.locator('#overlay-copy')).toContainText('Волна 1');
  await page.getByRole('button', { name: 'Начать заново', exact: true }).click();
  const reset = await getState(page); expect(reset.ship.health).toBe(3); expect(reset.endless.points).toBe(3);
  expect(reset.endless.skills).toEqual({ plasma: 0, regen: 0, shield: 0 });
});

test('detour preserves upgrades and timers, leaving endless removes its HUD and controls', async ({ page }) => {
  await start(page); await skill(page, 'shield', 1).click(); await page.getByRole('button', { name: 'В бой', exact: true }).click();
  await page.clock.runFor(100); const initial = await getState(page);
  await page.getByRole('button', { name: 'Сыграть наоборот', exact: true }).click();
  await expect(page.locator('#endless-hud')).toBeHidden();
  await page.getByRole('button', { name: 'Вернуться к миссии', exact: true }).click();
  expect(await getState(page)).toEqual(initial);
  await expect(page.getByTestId('game-status')).toHaveText('Пауза');
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await page.evaluate(() => {
    const api = window.__ASTEROIDS_TEST__, s = api.getState(); s.status = 'gameover'; api.setState(s); api.advance();
  });
  await page.getByLabel('Миссия', { exact: true }).selectOption('first-flight');
  await expect(page.locator('#endless-hud')).toBeHidden();
  await expect(page.locator('#skill-tree-button')).toBeHidden();
  await expect(page.locator('html')).not.toHaveAttribute('data-endless');
});

test('boss projectiles cannot damage through an edge but can hit after the ship really wraps', async ({ page }) => {
  await start(page); await page.getByRole('button', { name: 'В бой', exact: true }).click();
  await summonBoss(page);
  for (const [shipX, shipY, shipVx, shipVy, shotX, shotY, shotVx, shotVy, hp] of [
    [22, 130, 0, 0, 969, 130, 187, 0, '3 / 3'],
    [22, 130, 0, 0, 950, 130, 187, 0, '3 / 3'],
    [2, 500, 0, 0, 957, 500, 0, 0, '3 / 3'],
    [100, 2, 0, 0, 100, 637, 0, 0, '3 / 3'],
    [2, 500, -300, 0, 957, 500, 0, 0, '2 / 3'],
    [100, 2, 0, -300, 100, 637, 0, 0, '2 / 3'],
    [2, 2, -230, -230, 957, 637, 0, 0, '2 / 3'],
  ]) {
    await page.evaluate(({ shipX, shipY, shipVx, shipVy, shotX, shotY, shotVx, shotVy }) => {
      const api = window.__ASTEROIDS_TEST__, s = api.getState();
      Object.assign(s.ship, { x: shipX, y: shipY, vx: shipVx, vy: shipVy, health: 3, invulnerable: 0 });
      s.endless.boss.cooldown = 99;
      s.endless.projectiles = [{ x: shotX, y: shotY, vx: shotVx, vy: shotVy, ttl: 3, radius: 6 }];
      api.setState(s); api.advance();
    }, { shipX, shipY, shipVx, shipVy, shotX, shotY, shotVx, shotVy });
    await expect(page.locator('#endless-health')).toHaveText(hp);
  }
});

test('tree and boss fit narrow screens and reduced motion, and keyboard can reach every purchase', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 }); await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const dialog = page.getByRole('dialog'), box = await dialog.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(360);
  await skill(page, 'plasma', 1).focus(); await page.keyboard.press('Enter');
  await expect(skill(page, 'plasma', 1)).toHaveAttribute('data-learned', 'true');
  await page.getByRole('button', { name: 'В бой', exact: true }).click(); await summonBoss(page);
  await page.clock.runFor(30);
  await expect(page.locator('#boss-health')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
