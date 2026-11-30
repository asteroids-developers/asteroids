import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.__gameErrors = errors;
});

test.afterEach(async ({ page }) => {
  expect(page.__gameErrors).toEqual([]);
});

test('Star Wars mission restyles the menu and field, and switching back restores classic', async ({ page }) => {
  await page.goto('/');
  const picker = page.getByLabel('Миссия', { exact: true });
  await picker.selectOption('death-star-trench');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'star-wars');
  await expect(page.locator('.masthead .eyebrow')).toHaveText('Давным-давно в далёкой-далёкой галактике…');
  await expect(page.locator('.edition-number')).toHaveText('IV');
  await expect(page.locator('#start')).toHaveCSS('background-color', 'rgb(255, 232, 31)');
  await expect.poll(() => page.locator('#game').evaluate(canvas =>
    [...canvas.getContext('2d').getImageData(20, 20, 1, 1).data])).toEqual([2, 3, 6, 255]);

  await picker.selectOption('first-flight');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'classic');
  await expect(page.locator('.masthead .eyebrow')).toHaveText('AIDEV / ЛАБОРАТОРИЯ ПОЛЁТОВ');
  await expect(page.locator('.edition-number')).toHaveText('01');
});

test('Star Wars mission ends with themed titles', async ({ page }) => {
  await page.goto('/?mission=death-star-trench');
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
  await expect(page.getByRole('heading', { name: 'Империя наносит ответный удар' })).toBeVisible();
});

test('a long Star Wars briefing stays inside the arena on a 320px screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/?mission=death-star-trench');
  const box = selector => page.locator(selector).evaluate(element => {
    const { top, bottom } = element.getBoundingClientRect();
    return { top, bottom };
  });
  const arena = await box('.arena');
  const overlay = await box('#overlay');
  expect(overlay.top).toBeGreaterThanOrEqual(arena.top - 0.5);
  expect(overlay.bottom).toBeLessThanOrEqual(arena.bottom + 0.5);
  // The control under the arena must receive its own clicks, not the start button's.
  // Other panels can push it below a 780px viewport, and elementFromPoint only sees the viewport.
  await page.locator('#switch-mode').scrollIntoViewIfNeeded();
  const covered = await page.locator('#switch-mode').evaluate(button => {
    const { left, top, width, height } = button.getBoundingClientRect();
    return document.elementFromPoint(left + width / 2, top + height / 2)?.closest('button')?.id;
  });
  expect(covered).toBe('switch-mode');
  const start = page.getByRole('button', { name: 'Начать полёт', exact: true });
  await start.scrollIntoViewIfNeeded();
  await start.click();
  await expect(page.getByTestId('game-status')).toHaveText('Полёт идёт');
});
