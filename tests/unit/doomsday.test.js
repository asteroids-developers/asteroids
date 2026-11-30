import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, stepGame, WORLD } from '../../src/game/core.js';
import { DOOMSDAY } from '../../src/game/doomsday.js';
import { validateMission } from '../../src/missions/schema.js';

const mission = validateMission(JSON.parse(readFileSync(new URL('../../src/missions/presets/brainrot-tsar-bomba.json', import.meta.url))));
const rock = (id, x, y, size = 3) => ({ id, x, y, size, vx: 0, vy: 0, angle: 0, spin: 0 });
function beforeBlast() {
  const state = createGame(mission);
  state.elapsed = mission.durationSeconds - 0.01;
  state.ship.invulnerable = 100;
  return state;
}

test('brainrot preset loads an isolated finale and a directed, bounded stream', () => {
  const initial = createGame(mission);
  assert.equal(mission.theme, 'brainrot');
  assert.equal(initial.doomsday.phase, 'countdown');
  assert.ok(initial.asteroids.every(asteroid => asteroid.vx < 0));
  initial.asteroids = [];
  initial.spawnCountdown = 0;
  const spawned = stepGame(initial, {}, 0.01);
  assert.equal(spawned.asteroids.length, 1);
  assert.ok(spawned.asteroids[0].x > WORLD.width);
  assert.equal(spawned.status, 'playing');
  assert.equal(spawned.wave, 1);
  assert.equal(createGame().doomsday, undefined);
  assert.throws(() => createGame({ mode: 'brainrot', ufoEnabled: true }), /UFO/);
});

test('deadline starts the bomb animation before victory and clears player shots', () => {
  const previous = beforeBlast();
  previous.bullets = [{ id: 900, x: 0, y: 0, vx: 0, vy: 0, ttl: 1 }];
  const saved = structuredClone(previous);
  const blast = stepGame(previous, {}, 0.03);
  assert.deepEqual(previous, saved);
  assert.equal(blast.elapsed, mission.durationSeconds);
  assert.equal(blast.status, 'playing');
  assert.equal(blast.doomsday.phase, 'blast');
  assert.equal(blast.doomsday.blastElapsed, 0);
  assert.equal(blast.asteroids.length, previous.asteroids.length);
  assert.deepEqual(blast.bullets, []);
});

test('shockwave vaporizes all sizes at field edges without duplicate points or fragments', () => {
  const initial = beforeBlast();
  initial.asteroids = [rock(901, 480, 320), rock(902, 0, 0, 2), rock(903, WORLD.width + 42, WORLD.height - 42, 1)];
  let state = stepGame(initial, {}, 0.02);
  const atDetonation = structuredClone(state);
  state = stepGame(state, { fire: true, thrust: true, left: true }, 0.01);
  assert.equal(state.doomsday.eliminated, 1);
  assert.equal(state.score, 20);
  assert.equal(state.asteroids.length, 2);
  assert.equal(atDetonation.doomsday.eliminated, 0);
  const frozenShip = structuredClone(state.ship);
  const rng = state.rng;
  for (let n = 0; n < 65; n++) state = stepGame(state, { fire: true, thrust: true }, 0.05);
  assert.equal(state.status, 'won');
  assert.equal(state.doomsday.phase, 'complete');
  assert.equal(state.doomsday.blastElapsed, DOOMSDAY.blastSeconds);
  assert.equal(state.doomsday.eliminated, 3);
  assert.equal(state.destroyed, 3);
  assert.equal(state.score, 170);
  assert.deepEqual(state.asteroids, []);
  assert.deepEqual(state.bullets, []);
  assert.deepEqual(state.ship, frozenShip);
  assert.equal(state.lives, 3);
  assert.equal(state.rng, rng);
  assert.ok(Math.abs(state.elapsed - (mission.durationSeconds + DOOMSDAY.blastSeconds)) < 1e-9);
  assert.strictEqual(stepGame(state, { fire: true }, 0.05), state);
});

test('last-life collision at detonation loses before the finale can begin', () => {
  const state = beforeBlast();
  state.lives = 1;
  state.ship.invulnerable = 0;
  state.asteroids = [rock(901, state.ship.x, state.ship.y)];
  const ended = stepGame(state, {}, 0.02);
  assert.equal(ended.status, 'gameover');
  assert.equal(ended.doomsday.phase, 'countdown');
  assert.equal(ended.lives, 0);
  assert.strictEqual(stepGame(ended, {}, 0.05), ended);
});

test('brainrot fragments use physical positions rather than wrapping stream collisions', () => {
  const state = createGame(mission);
  state.ship.x = 2;
  state.asteroids = [rock(901, WORLD.width + 20, state.ship.y)];
  state.bullets = [{ id: 902, x: 2, y: state.ship.y, vx: 0, vy: 0, ttl: 1 }];
  const next = stepGame(state, {}, 0.01);
  assert.equal(next.lives, 3);
  assert.equal(next.score, 0);
  state.asteroids = [rock(901, 100, 100)];
  state.bullets[0].x = 100;
  state.bullets[0].y = 100;
  const split = stepGame(state, {}, 0.01);
  assert.equal(split.score, 20);
  assert.deepEqual(split.asteroids.map(fragment => fragment.size), [2, 2]);
  assert.ok(split.asteroids.every(fragment => fragment.vx < 0));
});

test('entire seeded mission and finale reproduce exactly and replay resets everything', () => {
  const initial = createGame(mission);
  let a = initial;
  let b = structuredClone(initial);
  // Normal controls and normal damage: the actual preset must be completable.
  for (let n = 0; n < 2700 && a.status === 'playing'; n++) {
    const input = { fire: true, right: true, thrust: true };
    a = stepGame(a, input, 1 / 60);
    b = stepGame(b, input, 1 / 60);
  }
  assert.equal(a.status, 'won');
  assert.deepEqual(a.asteroids, []);
  assert.deepEqual(a, b);
  assert.deepEqual(createGame(a.settings), createGame(mission));
  const paused = stepGame(beforeBlast(), {}, 0.02);
  assert.strictEqual(stepGame(paused, {}, 0), paused);
});
