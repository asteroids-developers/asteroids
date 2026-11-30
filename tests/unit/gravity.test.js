import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, stepGame, WORLD, RADII } from '../../src/game/core.js';
import { GRAVITY, gravityPhase, applyGravity, crossesGravityCore } from '../../src/game/gravity.js';
import { validateMission } from '../../src/missions/schema.js';

const setup = () => {
  const game = createGame({ seed: 2718, mode: 'survival', gravityEnabled: true,
    asteroidCount: 4, asteroidSpeed: 0.8, spawnIntervalSeconds: 2 });
  game.asteroids = [];
  game.spawnCountdown = 10;
  return game;
};
const rock = (id, x, y, vx = 0) => ({ id, x, y, vx, vy: 0, size: 1, angle: 0, spin: 0 });
const shot = (id, x, y, vx = 0) => ({ id, x, y, vx, vy: 0, ttl: 1 });

test('gravity is opt-in, survives mission loading and rejects unsupported combinations', () => {
  assert.equal(createGame().settings.gravityEnabled, false);
  assert.equal(createGame().gravity, undefined);
  const mission = validateMission({ id: 'gravity', title: 'Праща', description: 'Тест',
    seed: 1, asteroidCount: 4, asteroidSpeed: 1, mode: 'survival', gravityEnabled: true });
  assert.deepEqual(createGame(mission).gravity, { absorbed: 0 });
  for (const options of [{ gravityEnabled: 'yes' }, { gravityEnabled: null },
    { gravityEnabled: true, mode: 'clear' }, { gravityEnabled: true, mode: 'dream-rally' },
    { gravityEnabled: true, mode: 'survival', ufoEnabled: true }]) {
    assert.throws(() => createGame(options), /Gravity/);
  }
});

test('each surge starts at 15 seconds, lasts 3 seconds and has a 2-second warning', () => {
  for (const time of [0, 2, 12.99, 18, 27.99, 33]) assert.equal(gravityPhase(time), 'calm');
  for (const time of [13, 14.99, 28, 29.99, 43]) assert.equal(gravityPhase(time), 'warning');
  for (const time of [15, 17.99, 30, 32.99, 45]) assert.equal(gravityPhase(time), 'surge');
});

test('the force is bounded, finite at the core and stronger nearby and during a surge', () => {
  const body = distance => ({ x: GRAVITY.x - distance, y: GRAVITY.y, vx: 0, vy: 0 });
  const far = body(200), near = body(100), surge = body(100), center = body(0);
  applyGravity(far, 1, 0.05); applyGravity(near, 1, 0.05);
  applyGravity(surge, 15, 0.05); applyGravity(center, 15, 0.05);
  assert.ok(far.vx > 0 && near.vx > far.vx);
  assert.ok(Math.abs(surge.vx / near.vx - GRAVITY.surgeMultiplier) < 1e-12);
  assert.ok(surge.vx <= GRAVITY.maxAcceleration * GRAVITY.surgeMultiplier * 0.05);
  assert.equal(center.vx, 0); assert.equal(center.vy, 0);
});

test('gravity bends ship, asteroid and bullet trajectories without mutating input state', () => {
  const game = setup();
  game.ship.x = 200; game.ship.y = 100;
  game.asteroids = [rock(100, 400, 150)];
  game.bullets = [shot(101, 300, 80, 200)];
  const original = structuredClone(game);
  const next = stepGame(game, {}, 0.05);
  assert.deepEqual(game, original);
  assert.deepEqual(next, stepGame(game, {}, 0.05));
  assert.ok(next.ship.vx > 0 && next.ship.vy > 0);
  assert.ok(next.asteroids[0].vx > 0 && next.asteroids[0].vy > 0);
  assert.ok(next.bullets[0].vx > 200 && next.bullets[0].vy > 0);
});

test('a tangential pass gains speed above the ordinary ship limit', () => {
  let game = setup();
  game.ship.x = GRAVITY.x - 150; game.ship.y = GRAVITY.y - 100;
  game.ship.vx = 340;
  let fastest = 340;
  for (let frame = 0; frame < 90; frame++) {
    game = stepGame(game, {}, 1 / 60);
    fastest = Math.max(fastest, Math.hypot(game.ship.vx, game.ship.vy));
  }
  assert.ok(fastest > 350);
  assert.equal(game.lives, 3);
});

test('the core absorbs rocks and shots without points, fragments or repeated counting', () => {
  const game = setup();
  game.asteroids = [{ ...rock(100, GRAVITY.x, GRAVITY.y), size: 3 }, rock(101, GRAVITY.x, GRAVITY.y)];
  game.bullets = [shot(102, GRAVITY.x, GRAVITY.y)];
  const next = stepGame(game, {}, 0.01);
  assert.equal(next.asteroids.length, 0); assert.equal(next.bullets.length, 0);
  assert.equal(next.gravity.absorbed, 2); assert.equal(next.destroyed, 0); assert.equal(next.score, 0);
  assert.equal(stepGame(next, {}, 0.01).gravity.absorbed, 2);
});

test('fast objects crossing the core are absorbed even when both endpoints are outside', () => {
  const game = setup();
  game.asteroids = [rock(100, GRAVITY.x - 100, GRAVITY.y, 5000)];
  game.bullets = [shot(101, GRAVITY.x - 100, GRAVITY.y, 5000)];
  const next = stepGame(game, {}, 0.05);
  assert.equal(next.gravity.absorbed, 1);
  assert.equal(next.asteroids.length, 0); assert.equal(next.bullets.length, 0);
});

test('wrapping past the field edge does not create a false core collision', () => {
  const game = setup();
  game.ship.x = WORLD.width - 1; game.ship.y = GRAVITY.y; game.ship.vx = 200;
  game.bullets = [shot(100, WORLD.width - 1, GRAVITY.y, 500)];
  const next = stepGame(game, {}, 0.05);
  assert.equal(next.lives, 3);
  assert.ok(next.ship.x < 20);
  assert.equal(next.bullets.length, 1); assert.ok(next.bullets[0].x < 30);
  const left = shot(101, 1, GRAVITY.y);
  applyGravity(left, 1, 0.05);
  assert.ok(left.vx > 0, 'the core pulls right, never through the left boundary');
});

test('core contact costs one life and respects respawn protection', () => {
  const game = setup();
  game.ship.x = GRAVITY.x - GRAVITY.radius - 12; game.ship.y = GRAVITY.y;
  // A simultaneous asteroid contact must not deduct a second life.
  game.asteroids = [{ ...rock(100, game.ship.x - 40, game.ship.y), size: 3 }];
  let next = stepGame(game, {}, 0.01);
  assert.equal(next.lives, 2);
  assert.equal(next.ship.x, WORLD.width / 2); assert.equal(next.ship.invulnerable, 2);
  next.ship.x = GRAVITY.x; next.ship.y = GRAVITY.y;
  next = stepGame(next, {}, 0.01);
  assert.equal(next.lives, 2);
});

test('last-life core contact beats victory at the deadline', () => {
  const game = setup();
  game.elapsed = 59.99; game.lives = 1;
  game.ship.x = GRAVITY.x; game.ship.y = GRAVITY.y;
  const next = stepGame(game, {}, 0.05);
  assert.equal(next.status, 'gameover'); assert.equal(next.lives, 0);
  assert.equal(next.elapsed, 60); assert.equal(stepGame(next, {}, 0.05), next);
});

test('dense initial fields avoid the core as well as the ship', () => {
  for (let seed = 0; seed < 30; seed++) {
    const game = createGame({ seed, mode: 'survival', gravityEnabled: true, asteroidCount: 30 });
    assert.equal(game.asteroids.length, 30);
    assert.ok(game.asteroids.every(rock => !crossesGravityCore(rock, rock, RADII[rock.size] + 12)));
  }
});

test('the complete mission remains deterministic, wins and resets its gravity state', () => {
  const initial = createGame({ seed: 2718, mode: 'survival', gravityEnabled: true });
  let a = structuredClone(initial), b = structuredClone(initial);
  a.ship.invulnerable = b.ship.invulnerable = 100;
  for (let frame = 0; frame < 1201 && a.status === 'playing'; frame++) {
    const controls = { thrust: frame % 120 < 60, right: frame % 90 < 30, fire: true };
    a = stepGame(a, controls, 0.05); b = stepGame(b, controls, 0.05);
    assert.ok(a.asteroids.length <= 30);
  }
  assert.deepEqual(a, b); assert.equal(a.status, 'won'); assert.equal(a.elapsed, 60);
  assert.deepEqual(createGame(a.settings), initial);
});

test('the actual preset can be completed using only ordinary controls', () => {
  const mission = JSON.parse(readFileSync(new URL('../../src/missions/presets/gravity-slingshot.json', import.meta.url), 'utf8'));
  let game = createGame(mission);
  // Continuous thrust/fire with a small clockwise course correction each second.
  // No injected state, extra lives or invulnerability: this guards playability.
  for (let frame = 0; frame < 3601 && game.status === 'playing'; frame++) {
    game = stepGame(game, { thrust: true, fire: true, right: frame % 60 === 0 }, 1 / 60);
  }
  assert.equal(game.status, 'won'); assert.equal(game.elapsed, 60);
  assert.ok(game.lives > 0); assert.ok(game.gravity.absorbed > 0);
});
