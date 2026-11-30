import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, stepGame, WORLD } from '../../src/game/core.js';
import { validateMission } from '../../src/missions/schema.js';

const start = () => createGame({ mode: 'asteroid-escape' });

function frames(state, count, input = {}) {
  for (let i = 0; i < count; i++) state = stepGame(state, input, 1 / 60);
  return state;
}

test('standalone asteroid escape cannot enter the mission picker through a preset', () => {
  const settings = start().settings;
  assert.throws(() => validateMission({
    ...settings, id: 'escape', title: 'Escape', description: 'Dodge',
  }), /standalone mode/);
});

test('the rock moves directly at the same speed in any direction, wrapping at both edges', () => {
  const state = start();
  const still = stepGame(state, { right: true, left: true, fire: true, dash: true });
  assert.equal(still.rock.x, state.rock.x);
  assert.equal(still.rock.y, state.rock.y);
  assert.deepEqual(still.shots, []);

  const diagonal = stepGame(state, { up: true, left: true }, 0.05);
  const dx = state.rock.x - diagonal.rock.x;
  const dy = state.rock.y - diagonal.rock.y;
  assert.ok(dx > 0 && Math.abs(dx - dy) < 1e-9);
  assert.ok(Math.abs(Math.hypot(dx, dy) - 260 * 0.05) < 1e-9);
  assert.equal(stepGame(diagonal).rock.x, diagonal.rock.x);
  state.rock.x = WORLD.width - 1;
  state.rock.y = WORLD.height - 1;
  const wrapped = stepGame(state, { down: true, right: true }, 0.05);
  assert.ok(wrapped.rock.x < 10 && wrapped.rock.y < 10);
});

test('patrol fires after two seconds and every 1.5 seconds; a rock can dodge the first shot', () => {
  const initial = start();
  const before = frames(initial, 119);
  assert.deepEqual(before.shots, []);
  const fired = stepGame(before);
  assert.equal(fired.shots.length, 1);
  assert.ok(Math.abs(fired.hunter.x - initial.hunter.x - 180) < 1e-9);
  const [shot] = fired.shots;
  assert.ok(Math.abs(Math.hypot(shot.vx, shot.vy) - 230) < 1e-9);
  assert.equal(frames(fired, 90).status, 'gameover');

  const dodged = frames(fired, 89, { right: true });
  assert.equal(dodged.status, 'playing');
  assert.equal(dodged.shots.length, 1);
  assert.equal(dodged.shots[0].vx, shot.vx);
  assert.equal(dodged.shots[0].vy, shot.vy);
  assert.equal(stepGame(dodged).shots.length, 2);
  assert.deepEqual(dodged, frames(fired, 89, { right: true }));
  assert.deepEqual(initial, start());
  const survived = frames(initial, 30 * 60, { right: true });
  assert.equal(survived.status, 'won');
  assert.equal(survived.elapsed, 30);
});

test('the hunter takes aim across the seam, and shots wrap and expire', () => {
  const state = start();
  Object.assign(state.hunter, { x: WORLD.width - 40, y: 100 });
  Object.assign(state.rock, { x: 100, y: 100 });
  state.nextShotAt = 0.01;
  let next = stepGame(state, {}, 0.01);
  assert.equal(next.shots[0].vx, 230);
  assert.equal(next.shots[0].vy, 0);
  next = frames(next, 8);
  assert.ok(next.shots[0].x < 15);
  assert.equal(next.status, 'playing');
  assert.equal(frames(next, 30).status, 'gameover');

  next.shots[0].ttl = 0.01;
  assert.deepEqual(stepGame(next).shots, []);
});

test('a hit across a corner beats timeout, terminal states freeze, and restarting resets the round', () => {
  const finalTick = start();
  finalTick.elapsed = 29.99;
  finalTick.nextShotAt = 31;
  Object.assign(finalTick.rock, { x: 2, y: 3 });
  const won = stepGame(finalTick, {}, 0.05);
  assert.equal(won.status, 'won');
  assert.equal(won.elapsed, 30);
  assert.equal(stepGame(won), won);
  finalTick.shots = [1, 2].map(n => ({ x: WORLD.width - n, y: WORLD.height - n, vx: 0, vy: 0, ttl: 1 }));
  const before = structuredClone(finalTick);
  const lost = stepGame(finalTick, {}, 0.05);
  assert.equal(lost.elapsed, 30);
  assert.equal(lost.status, 'gameover');
  assert.equal(stepGame(lost), lost);
  assert.deepEqual(finalTick, before);
  assert.deepEqual(createGame(lost.settings), start());
});
