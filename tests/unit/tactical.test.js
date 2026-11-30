import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, stepGame, WORLD } from '../../src/game/core.js';
import { tacticalTimeScale } from '../../src/game/tactical.js';

const mission = JSON.parse(readFileSync(new URL('../../src/missions/presets/time-waits.json', import.meta.url)));
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
function scene() {
  const state = createGame(mission);
  Object.assign(state.ship, { vx: 100, vy: -40, cooldown: 0.15, invulnerable: 1 });
  state.asteroids = [{ id: 100, x: 200, y: 100, vx: 60, vy: 20, size: 3, angle: 1, spin: 0.5 }];
  state.bullets = [{ id: 101, x: 10, y: 200, vx: -150, vy: 20, ttl: 0.8 }];
  state.nextId = 102;
  return state;
}

test('tactical time responds only to thrust or held fire, including cooldown', () => {
  for (const input of [{}, { left: true }, { right: true }, { left: true, right: true }, { dash: true }]) {
    assert.equal(tacticalTimeScale(input), 0.08);
    const next = stepGame(scene(), input, 0.05);
    assert.equal(next.timeScale, 0.08);
    close(next.elapsed, 0.004);
  }
  for (const input of [{ thrust: true }, { fire: true }, { fire: true, left: true }]) {
    const next = stepGame(scene(), input, 0.05);
    assert.equal(next.timeScale, 1);
    close(next.elapsed, 0.05);
    close(next.ship.cooldown, 0.1);
  }
});

test('idle slows every world clock and body together, with full-speed rotation', () => {
  const initial = scene();
  const frozen = structuredClone(initial);
  const next = stepGame(initial, { right: true }, 0.05);
  const worldDt = 0.004;
  close(next.ship.angle - initial.ship.angle, 3.6 * 0.05);
  close(next.ship.vx, 100 * Math.exp(-0.12 * worldDt));
  close(next.ship.vy, -40 * Math.exp(-0.12 * worldDt));
  close(next.ship.x, initial.ship.x + next.ship.vx * worldDt);
  close(next.ship.y, initial.ship.y + next.ship.vy * worldDt);
  close(next.ship.cooldown, 0.15 - worldDt);
  close(next.ship.invulnerable, 1 - worldDt);
  close(next.asteroids[0].x, 200 + 60 * worldDt);
  close(next.asteroids[0].y, 100 + 20 * worldDt);
  close(next.asteroids[0].angle, 1 + 0.5 * worldDt);
  close(next.bullets[0].x, 10 - 150 * worldDt);
  close(next.bullets[0].y, 200 + 20 * worldDt);
  close(next.bullets[0].ttl, 0.8 - worldDt);
  close(next.elapsed, worldDt);
  assert.deepEqual(initial, frozen);
});

test('full pace matches ordinary clear physics and slow pace matches its smaller step', () => {
  for (const input of [{}, { fire: true }, { thrust: true, right: true }]) {
    const tactical = scene();
    const normal = structuredClone(tactical);
    normal.settings.mode = 'clear';
    delete normal.timeScale;
    const expected = stepGame(normal, input, input.thrust || input.fire ? 0.05 : 0.004);
    const actual = stepGame(tactical, input, 0.05);
    actual.settings.mode = 'clear';
    delete actual.timeScale;
    assert.deepEqual(actual, expected);
  }
});

test('dt validation and bounding happen before the slow multiplier; zero and terminal freeze', () => {
  const state = scene();
  for (const dt of [NaN, Infinity, -1]) assert.throws(() => stepGame(state, {}, dt), /time step/);
  assert.equal(stepGame(state, { fire: true }, 0), state);
  assert.deepEqual(stepGame(state, { right: true }, 10), stepGame(state, { right: true }, 0.05));
  const ended = { ...state, status: 'gameover' };
  assert.equal(stepGame(ended, { fire: true }, 0.05), ended);
});

test('slowed bullets expire and toroidal hits score only once with inherited fragments', () => {
  const state = scene();
  state.asteroids[0] = { ...state.asteroids[0], x: WORLD.width - 2, y: 100, vx: 0, vy: 0 };
  state.bullets = [101, 102].map(id => ({ id, x: 2, y: 100, vx: 0, vy: 0, ttl: 1 }));
  state.bullets.push({ id: 103, x: 300, y: 200, vx: 0, vy: 0, ttl: 0.003 });
  state.nextId = 104;
  const next = stepGame(state, {}, 0.05);
  assert.equal(next.destroyed, 1);
  assert.equal(next.score, 20);
  assert.equal(next.asteroids.length, 2);
  assert.ok(next.asteroids.every(rock => rock.size === 2));
  assert.equal(next.bullets.length, 1);
  assert.equal(next.bullets[0].id, 102);
  assert.equal(next.status, 'playing');
});

test('last fragment wins without spawning and last-life contact loses without respawn', () => {
  const state = scene();
  state.asteroids[0] = { ...state.asteroids[0], size: 1, vx: 0, vy: 0 };
  state.bullets = [{ id: 101, x: 200, y: 100, vx: 0, vy: 0, ttl: 1 }];
  const won = stepGame(state, {}, 0.05);
  assert.equal(won.status, 'won');
  assert.equal(won.wave, 1);
  assert.equal(won.asteroids.length, 0);
  assert.equal(stepGame(won, { fire: true }), won);
  state.lives = 1;
  state.ship.invulnerable = 0;
  state.bullets = [];
  Object.assign(state.asteroids[0], { x: state.ship.x, y: state.ship.y });
  const lost = stepGame(state, {}, 0.05);
  assert.equal(lost.status, 'gameover');
  assert.equal(lost.lives, 0);
});

test('tactical state is deterministic, resets completely and never leaks into other modes', () => {
  const initial = createGame(mission);
  let a = initial, b = createGame(mission);
  for (let frame = 0; frame < 600; frame++) {
    const input = { fire: frame % 17 < 5, left: frame % 30 < 20, thrust: frame % 100 < 10 };
    a = stepGame(a, input);
    b = stepGame(b, input);
  }
  assert.deepEqual(a, b);
  assert.deepEqual(createGame(a.settings), initial);
  assert.equal(initial.timeScale, 0.08);
  for (const mode of ['waves', 'clear', 'survival', 'dream-rally']) {
    const state = stepGame(createGame({ mode }), { right: true }, 0.05);
    assert.equal(Object.hasOwn(state, 'timeScale'), false);
    close(state.elapsed, 0.05);
  }
});

test('a complete tactical flight wins all 21 hits using only steering and firing inputs', () => {
  let state = createGame(mission);
  let frames = 0, fast = 0, slow = 0;
  const delta = (value, size) => ((value + size / 2) % size + size) % size - size / 2;
  while (state.status === 'playing' && frames++ < 1800) {
    const target = state.asteroids.map(rock => {
      const dx = delta(rock.x - state.ship.x, WORLD.width);
      const dy = delta(rock.y - state.ship.y, WORLD.height);
      const travel = Math.hypot(dx, dy) / 550;
      return { x: dx + rock.vx * travel, y: dy + rock.vy * travel, distance: Math.hypot(dx, dy) };
    }).sort((a, b) => a.distance - b.distance)[0];
    const angle = delta(Math.atan2(target.y, target.x) - state.ship.angle, Math.PI * 2);
    // Read the live world and send normal controls; never write ships, shots or targets.
    state = stepGame(state, { left: angle < -0.03, right: angle > 0.03, fire: Math.abs(angle) < 0.12 });
    if (state.timeScale === 1) fast++; else slow++;
  }
  assert.equal(state.status, 'won');
  assert.equal(state.destroyed, 21);
  assert.equal(state.score, 1560);
  assert.equal(state.lives, 3);
  assert.equal(state.asteroids.length, 0);
  assert.equal(state.wave, 1);
  assert.ok(fast > 100 && slow > 100, 'exercise both pacing states during the real flight');
  assert.deepEqual(createGame(state.settings), createGame(mission));
});


test('pointer aiming keeps the slow world clock and still shares the thrust heading', () => {
  const initial = createGame(mission);
  const pointer = { x: initial.ship.x + 100, y: initial.ship.y };
  const aimed = stepGame(initial, { pointer, left: true }, 0.05);
  close(aimed.ship.angle, 0);
  close(aimed.elapsed, 0.004);
  assert.equal(aimed.timeScale, 0.08);
  const thrust = stepGame(initial, { pointer, thrust: true }, 0.05);
  assert.equal(thrust.timeScale, 1);
  assert.ok(thrust.ship.vx > 0);
  close(thrust.ship.vy, 0);
});
