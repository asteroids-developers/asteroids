import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, stepGame, WORLD, RADII, toroidalDistance } from '../../src/game/core.js';
import { MAX_HEALTH, MEDKIT_RADIUS } from '../../src/game/medkits.js';

const rock = (id, x, y, size = 1) => ({ id, x, y, vx: 0, vy: 0, size, angle: 0, spin: 0 });
const bullet = (id, x, y) => ({ id, x, y, vx: 0, vy: 0, ttl: 1 });
function scene() {
  const game = createGame({ seed: 42 });
  game.asteroids = [rock(100, 100, 100), rock(101, 800, 500)];
  game.nextId = 200;
  return game;
}

test('same seed produces the same initial world and trajectory', () => {
  let a = createGame({ seed: 42 });
  let b = createGame({ seed: 42 });
  assert.deepEqual(a, b);
  for (let i = 0; i < 120; i++) {
    a = stepGame(a, { thrust: true, right: true, fire: true }, 1 / 60);
    b = stepGame(b, { thrust: true, right: true, fire: true }, 1 / 60);
  }
  assert.deepEqual(a, b);
  assert.notDeepEqual(createGame({ seed: 41 }).asteroids, b.asteroids);
});

test('thrust changes velocity and releasing it preserves inertia', () => {
  const initial = scene();
  const moving = stepGame(initial, { thrust: true }, 0.05);
  assert.ok(moving.ship.vy < 0);
  const coasting = stepGame(moving, {}, 0.05);
  assert.ok(coasting.ship.y < moving.ship.y);
  assert.equal(initial.ship.vy, 0, 'updates must not mutate the input state');
});

test('ship wraps around the world', () => {
  const game = scene();
  game.ship.x = WORLD.width - 1;
  game.ship.vx = 200;
  assert.ok(stepGame(game, {}, 0.02).ship.x < 10);
});

test('pointer aiming turns the ship toward the cursor and overrides keys', () => {
  const game = scene();
  const east = stepGame(game, { pointer: { x: 780, y: 320 }, left: true }, 1 / 60);
  assert.equal(east.ship.angle, 0);
  assert.equal(east.ship.vx, 0, 'aiming must not add velocity');
  assert.equal(stepGame(game, { pointer: { x: 480, y: 20 } }, 1 / 60).ship.angle, -Math.PI / 2);
  assert.equal(stepGame(game, { pointer: { x: 480, y: 480 } }, 1 / 60).ship.angle, Math.PI / 2);
});

test('a cursor on the ship or invalid coordinates keeps the keyboard usable', () => {
  const game = scene();
  game.ship.angle = 1;
  const onShip = stepGame(game, { pointer: { x: game.ship.x, y: game.ship.y } }, 1 / 60);
  assert.equal(onShip.ship.angle, 1);
  const invalid = stepGame(game, { pointer: { x: NaN, y: 10 }, right: true }, 1 / 60);
  assert.ok(Number.isFinite(invalid.ship.angle));
  assert.ok(Math.abs(invalid.ship.angle - (1 + 3.6 / 60)) < 1e-12);
});

test('shots fire along the pointer heading', () => {
  const next = stepGame(scene(), { pointer: { x: 480, y: 0 }, fire: true }, 1 / 60);
  assert.equal(next.bullets.length, 1);
  assert.ok(next.bullets[0].vy < -500);
  assert.ok(Math.abs(next.bullets[0].vx) < 1e-6);
});

test('firing has a cooldown and expired bullets disappear', () => {
  let game = stepGame(scene(), { fire: true }, 0.01);
  assert.equal(game.bullets.length, 1);
  game = stepGame(game, { fire: true }, 0.01);
  assert.equal(game.bullets.length, 1);
  game.bullets[0].ttl = 0.001;
  assert.equal(stepGame(game, {}, 0.01).bullets.length, 0);
});

test('a large asteroid splits into two medium ones and gives 20 points', () => {
  const game = scene();
  game.asteroids[0].size = 3;
  game.bullets = [bullet(50, 100, 100)];
  const next = stepGame(game, {}, 0.01);
  assert.equal(next.score, 20);
  assert.equal(next.asteroids.filter(a => a.size === 2).length, 2);
  assert.equal(next.bullets.length, 0);
});

test('medium and small asteroids give 50 and 100 points', () => {
  for (const [size, score] of [[2, 50], [1, 100]]) {
    const game = scene();
    game.asteroids[0].size = size;
    game.bullets = [bullet(50, 100, 100)];
    const next = stepGame(game, {}, 0.01);
    assert.equal(next.score, score);
    assert.equal(next.asteroids.filter(a => a.id >= 200 && a.size === size - 1).length, size === 2 ? 2 : 0);
  }
});

test('two bullets cannot score the same asteroid twice', () => {
  const game = scene();
  game.bullets = [bullet(50, 100, 100), bullet(51, 100, 100)];
  assert.equal(stepGame(game, {}, 0.01).score, 100);
});

test('collisions account for opposite world edges', () => {
  const game = scene();
  game.asteroids[0].x = WORLD.width - 2;
  game.bullets = [bullet(50, 2, 100)];
  assert.equal(stepGame(game, {}, 0.01).score, 100);
});

test('asteroid hits cost one health each and only empty health costs a life', () => {
  const game = scene();
  game.ship.x = 100;
  game.ship.y = 100;
  game.asteroids.push(rock(102, game.ship.x, game.ship.y));
  const hit = stepGame(game, {}, 0.01);
  assert.equal(game.ship.health, MAX_HEALTH);
  assert.equal(hit.ship.health, 2);
  assert.equal(hit.lives, 3);
  assert.equal(hit.ship.x, 100);
  assert.ok(hit.ship.invulnerable > 0);
  assert.equal(stepGame(hit, {}, 0.01).ship.health, 2);

  hit.ship.invulnerable = 0;
  const secondHit = stepGame(hit, {}, 0.01);
  assert.equal(secondHit.ship.health, 1);
  assert.equal(secondHit.lives, 3);
  secondHit.ship.invulnerable = 0;
  const respawned = stepGame(secondHit, {}, 0.01);
  assert.equal(respawned.lives, 2);
  assert.equal(respawned.ship.health, MAX_HEALTH);
  assert.equal(respawned.ship.x, WORLD.width / 2);
  assert.ok(respawned.ship.invulnerable > 0);
});

test('medkits are picked up across an edge at damaged and full health', () => {
  for (const health of [MAX_HEALTH - 1, MAX_HEALTH]) {
    const game = scene();
    game.lives = 2;
    game.ship.x = 1;
    game.ship.health = health;
    const distant = { x: 300, y: 200 };
    game.medkits.items = [{ x: WORLD.width - 1, y: game.ship.y }, distant];

    const next = stepGame(game, {}, 0.01);
    assert.equal(next.ship.health, MAX_HEALTH);
    assert.equal(next.lives, 2);
    assert.deepEqual(next.medkits.items, [distant]);
    assert.equal(game.medkits.items.length, 2);
  }
});

test('medkits start scattered in open space and replenish one at a time', () => {
  const game = createGame({ seed: 42, asteroidCount: 30 });
  assert.equal(game.medkits.items.length, 3);
  for (const [index, kit] of game.medkits.items.entries()) {
    assert.ok(kit.x > MEDKIT_RADIUS && kit.x < WORLD.width - MEDKIT_RADIUS);
    assert.ok(kit.y > MEDKIT_RADIUS && kit.y < WORLD.height - MEDKIT_RADIUS);
    assert.ok(toroidalDistance(kit, game.ship) >= 100);
    assert.ok(game.medkits.items.slice(index + 1).every(other => toroidalDistance(kit, other) >= 100));
    assert.ok(game.asteroids.every(asteroid =>
      toroidalDistance(kit, asteroid) > RADII[asteroid.size] + MEDKIT_RADIUS));
  }
  game.medkits.items = [];
  game.medkits.spawnCountdown = 0.02;
  const waiting = stepGame(game, {}, 0.01);
  assert.equal(waiting.medkits.items.length, 0);
  const replenished = stepGame(waiting, {}, 0.01);
  assert.equal(replenished.medkits.items.length, 1);
  assert.equal(replenished.rng, game.rng);
  assert.equal(stepGame(replenished, {}, 0.01).medkits.items.length, 1);
});

test('last life ends the game and further updates do nothing', () => {
  const game = scene();
  game.lives = 1;
  game.ship.health = 1;
  game.asteroids[0].x = game.ship.x;
  game.asteroids[0].y = game.ship.y;
  game.medkits.items = [{ x: game.ship.x, y: game.ship.y }];
  const ended = stepGame(game, {}, 0.01);
  assert.equal(ended.status, 'gameover');
  assert.equal(ended.lives, 0);
  assert.equal(ended.ship.health, 0);
  assert.equal(ended.medkits.items.length, 1);
  assert.deepEqual(stepGame(ended, { thrust: true, fire: true }, 0.05), ended);
  assert.equal(createGame().lives, 3);
  assert.equal(createGame().score, 0);
});

test('clearing a wave spawns the next one away from the ship', () => {
  const game = scene();
  game.asteroids = [rock(100, 100, 100)];
  game.bullets = [bullet(50, 100, 100)];
  const next = stepGame(game, {}, 0.01);
  assert.equal(next.wave, 2);
  assert.equal(next.asteroids.length, next.settings.asteroidCount + 1);
  assert.equal(next.score, 100);
});

test('invalid time steps fail and zero time does not advance the game', () => {
  const game = scene();
  assert.throws(() => stepGame(game, {}, NaN), /time/i);
  assert.throws(() => stepGame(game, {}, -1), /time/i);
  assert.deepEqual(stepGame(game, { fire: true }, 0), game);
});

test('long frame gaps are bounded', () => {
  const game = scene();
  assert.deepEqual(stepGame(game, { thrust: true }, 10), stepGame(game, { thrust: true }, 0.05));
});

test('game parameters reject non-finite and invalid values', () => {
  for (const options of [{ seed: NaN }, { asteroidCount: 0 }, { asteroidCount: 31 }, { asteroidSpeed: 0 }]) {
    assert.throws(() => createGame(options));
  }
});

test('a rotating seam sends exactly two fragments along its current axis', () => {
  const game = scene();
  const target = rock(100, 100, 100, 3);
  target.spin = 1;
  target.angle = Math.PI / 2 - 0.01;
  game.asteroids = [target];
  game.bullets = [bullet(50, 100, 140), bullet(51, 100, 140)];
  const next = stepGame(game, {}, 0.01);
  assert.equal(next.score, 20);
  assert.equal(next.bullets.length, 1);
  assert.equal(next.asteroids.length, 2);
  assert.ok(next.asteroids.every(piece => piece.size === 2 && Math.abs(piece.vx) < 1e-8));
  assert.ok(next.asteroids[0].vy < 0 && next.asteroids[1].vy > 0);
});

test('in the belt only an on-seam hit can send a fragment back toward the ship', () => {
  const game = scene();
  game.settings.mode = 'survival';
  const target = rock(100, 100, 100, 3);
  game.asteroids = [target];
  Object.assign(game.ship, { x: 168, y: 100 });
  game.bullets = [bullet(50, 100, 140)];
  const normal = stepGame(game, {}, 0.01);
  assert.ok(normal.asteroids.every(piece => piece.vx < 0));
  game.bullets = [bullet(50, 140, 100)];
  let split = stepGame(game, {}, 0.01);
  for (let i = 0; i < 100 && split.ship.health === MAX_HEALTH; i++) split = stepGame(split);
  assert.equal(split.ship.health, MAX_HEALTH - 1);
  assert.equal(split.lives, 3);
});

test('a diagonal seam uses the visible copy of a rock at the world edge', () => {
  const game = scene();
  game.asteroids = [{ ...rock(100, WORLD.width - 8, 100, 3), angle: Math.PI / 4 }];
  game.bullets = [bullet(50, 20, 128)];
  const next = stepGame(game);
  assert.ok(next.asteroids.every(piece => Math.abs(piece.vx - piece.vy) < 1e-8));
  game.settings.mode = 'survival';
  assert.equal(stepGame(game).score, 0);
});

test('rightbound pieces leave the belt once their trailing edge is out', () => {
  const game = scene();
  game.settings.mode = 'survival';
  game.asteroids = [{ ...rock(100, WORLD.width + 24, 100, 2), vx: 80 }];
  assert.equal(stepGame(game, {}, 0.01).asteroids.length, 1);
  assert.equal(stepGame(game, {}, 0.05).asteroids.length, 0);
});
