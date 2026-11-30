import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, stepGame, WORLD } from '../../src/game/core.js';

function setup() {
  const state = createGame({ asteroidAliens: true, asteroidCount: 1 });
  Object.assign(state.asteroids[0], { x: 200, y: 200, vx: 0, vy: 0 });
  return state;
}

function addHit(state) {
  state.lightning.push({ x: state.ship.x, y: state.ship.y, vx: 0, vy: 0, ttl: 1 });
}

test('aliens live on some large asteroids only in missions that enable them', () => {
  const state = createGame({ asteroidAliens: true, asteroidCount: 6 });
  const hosts = state.asteroids.filter(rock => rock.alien);
  assert.equal(hosts.length, 2);
  assert.ok(hosts.every(rock => rock.size === 3));
  assert.deepEqual(createGame(state.settings), state);
  assert.ok(createGame().asteroids.every(rock => !rock.alien));
});

test('an alien aims across the closest edge and its lightning wraps to hit the ship', () => {
  let state = setup();
  const rock = state.asteroids[0];
  rock.x = 20;
  state.ship.x = WORLD.width - 20;
  state.ship.y = 150;
  rock.alien.cooldown = 0;

  state = stepGame(state);
  assert.equal(state.lightning.length, 1);
  assert.ok(state.lightning[0].vx < 0);
  for (let frame = 0; frame < 6; frame++) state = stepGame(state);
  assert.ok(state.lightning[0].x > WORLD.width - 10);
  for (let frame = 0; frame < 4 && state.lightning.length; frame++) state = stepGame(state);
  assert.equal(state.lightning.length, 0);
  assert.ok(state.ship.fireDisabledUntil > state.elapsed);
  assert.equal(state.lives, 3);
});

test('a repeated hit refreshes the firing lock while steering and existing shots still work', () => {
  let state = setup();
  state.asteroids[0].alien.cooldown = 10;
  state.bullets = [{ id: 100, x: 300, y: 300, vx: 50, vy: 0, ttl: 1 }];
  addHit(state);
  state = stepGame(state);
  const firstDeadline = state.ship.fireDisabledUntil;
  assert.equal(firstDeadline, state.elapsed + 2);

  state = stepGame(state, { fire: true, thrust: true, right: true });
  assert.equal(state.bullets.length, 1);
  assert.ok(state.bullets[0].x > 300);
  assert.ok(state.ship.y < WORLD.height / 2);
  assert.ok(state.ship.angle > -Math.PI / 2);
  addHit(state);
  state = stepGame(state, { fire: true });
  const newDeadline = state.ship.fireDisabledUntil;
  assert.ok(newDeadline > firstDeadline);
  assert.equal(newDeadline, state.elapsed + 2);

  state.elapsed = newDeadline - 0.03;
  state.bullets = [];
  state = stepGame(state, { fire: true }, 0.02);
  assert.equal(state.bullets.length, 0);
  state = stepGame(state, { fire: true }, 0.02);
  assert.equal(state.bullets.length, 1);
  assert.equal(state.lives, 3);
});

test('respawn protection absorbs lightning and destroyed hosts leave unarmed fragments', () => {
  let state = setup();
  const rock = state.asteroids[0];
  rock.alien.cooldown = 0;
  state.bullets = [{ id: 100, x: rock.x, y: rock.y, vx: 0, vy: 0, ttl: 1 }];
  state.ship.invulnerable = 2;
  addHit(state);

  state = stepGame(state);
  assert.equal(state.lightning.length, 0);
  assert.equal(state.ship.fireDisabledUntil, 0);
  assert.equal(state.score, 20);
  assert.equal(state.asteroids.length, 2);
  assert.ok(state.asteroids.every(fragment => fragment.size === 2 && !fragment.alien));
});
