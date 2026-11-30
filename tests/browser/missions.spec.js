import { test, expect } from '@playwright/test';

test('OIIA cats appear and intensify in every mission', async ({ page }) => {
  test.setTimeout(60_000);
  await page.route('https://www.youtube.com/embed/**', route => route.fulfill({ contentType: 'text/html', body: '' }));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const initialTime = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time: initialTime });
  await page.clock.pauseAt(new Date(initialTime.getTime() + 1000));
  await page.goto('/');
  const picker = page.getByLabel('Миссия', { exact: true });
  await expect(picker).not.toBeEmpty();
  const missionIds = await picker.locator('option').evaluateAll(options => options.map(option => option.value));

  for (const missionId of missionIds) {
    await test.step(missionId, async () => {
      await page.goto(`/?mission=${encodeURIComponent(missionId)}`);
      await expect(picker).toHaveValue(missionId);
      const cats = page.locator('.oiia-cats span');
      await expect(cats.first()).toBeHidden();
      await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
      await expect(cats).toHaveCount(12);
      await expect(cats.first()).toBeVisible();
      await page.clock.fastForward(30_000);
      await expect(cats).toHaveCount(36);

      await page.getByRole('checkbox', { name: 'Отключить визуальные эффекты' }).check();
      await expect(cats.first()).toBeHidden();
    });
  }
});

test('mission selection updates the briefing and the simulation', async ({ page }) => {
  await page.goto('/');
  const picker = page.getByLabel('Миссия', { exact: true });
  expect(await picker.locator('option').count()).toBeGreaterThanOrEqual(2);
  await picker.selectOption('rock-garden');
  await expect(page.getByRole('heading', { name: 'Плотный пояс', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(picker).toBeDisabled();
  const settings = await page.evaluate(() => window.__ASTEROIDS_TEST__.getState().settings);
  expect(settings).toEqual({ seed: 2026, asteroidCount: 8, asteroidSpeed: 1.6, mode: 'survival', durationSeconds: 60, spawnIntervalSeconds: 1.25, ufoEnabled: false, gravityEnabled: false });
});

test('a finished flight permits choosing a different mission', async ({ page }) => {
  await page.goto('/');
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
  const picker = page.getByLabel('Миссия', { exact: true });
  await expect(picker).toBeEnabled();
  await picker.selectOption('rock-garden');
  await expect(page.getByRole('heading', { name: 'Готовы к вылету?' })).toBeVisible();
  await expect(page.getByTestId('score')).toHaveText('0');
  await page.getByRole('button', { name: 'Начать полёт', exact: true }).click();
  await expect(page.getByTestId('lives')).toHaveText('3');
});
