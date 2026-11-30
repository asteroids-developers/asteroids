import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, stepGame } from '../../src/game/core.js';
import { createActionLatch } from '../../src/action-latch.js';
const settings = { mode: 'beyond-frame', seed: 7, asteroidCount: 1, asteroidSpeed: 1 };
const tick = (state, actions = []) => stepGame(state, { actions }, 1 / 60);
function depart() { let s = createGame(settings); for (let i = 0; i < 49; i++) s = tick(s); return s; }
test('legal input wins the complete rescue without state injection', () => {
  let s = depart();
  assert.equal(s.rescue.phase, 'beacons');
  for (const action of ['signal', 'power', 'coordinates', 'airlock']) s = tick(s, [action]);
  assert.equal(s.rescue.phase, 'return');
  for (let i = 0; i < 49; i++) s = tick(s);
  assert.equal(s.status, 'won'); assert.equal(s.rescue.phase, 'home'); assert.equal(s.score, 300);
  assert.deepEqual(tick(s, ['airlock']), s);
});
test('early, repeated, out of order and burst actions cannot bypass beacons', () => {
  const initial = createGame(settings);
  assert.equal(tick(initial, ['signal']).rescue.beacons, 0);
  let s = depart();
  assert.equal(tick(s, ['airlock']).rescue.beacons, 0);
  s = tick(s, ['signal', 'power', 'coordinates', 'airlock']);
  assert.equal(s.rescue.beacons, 1);
  assert.equal(tick(s, ['signal']).rescue.beacons, 1);
  assert.equal(tick(s, ['coordinates']).rescue.beacons, 1);
  assert.equal(initial.rescue.travel, 0);
  assert.deepEqual(createGame(settings), initial);
});
test('action latch retains brief events until fixed step and consumes once', () => {
  const latch = createActionLatch();
  latch.push('signal'); latch.push('dash');
  assert.deepEqual(latch.take(), ['signal', 'dash']);
  assert.deepEqual(latch.take(), []);
  latch.push('power'); latch.clear(); assert.deepEqual(latch.take(), []);
});
test('zero time does not consume or advance simulation; fixed input is deterministic', () => {
  const s = depart();
  assert.strictEqual(stepGame(s, { actions: ['signal'] }, 0), s);
  assert.deepEqual(tick(s, ['signal']), tick(structuredClone(s), ['signal']));
});
