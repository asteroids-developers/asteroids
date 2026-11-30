import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, stepGame, WORLD } from '../../src/game/core.js';
import { PARRY, reflectedVelocity } from '../../src/game/parry.js';
import mission from '../../src/missions/presets/return-to-sender.json' with { type: 'json' };

const setup = () => {
  const state = createGame(mission);
  state.asteroids = [];
  state.ufo = { id: 90, x: 100, y: 100, vx: 0, cooldown: 10 };
  return state;
};
const shot = (id, x, y, vx = 0, vy = 0) => ({ id, x, y, vx, vy, ttl: 2 });
const steps = (state, n, input = {}, dt = 0.01) => {
  for (let i = 0; i < n; i++) state = stepGame(state, input, dt);
  return state;
};

test('parry is deterministic, immutable, edge triggered and never fires the gun', () => {
  const state = setup(), before = structuredClone(state);
  let next = stepGame(state, { fire: true }, 0.01);
  assert.deepEqual(state, before);
  assert.deepEqual(next, stepGame(state, { fire: true }, 0.01));
  assert.equal(next.bullets.length, 0);
  assert.ok(Math.abs(next.parry.remaining - 0.21) < 1e-10);
  next = steps(next, 20, { fire: true });
  assert.ok(next.parry.remaining > 0);
  next = stepGame(next, { fire: true }, 0.01);
  assert.ok(next.parry.remaining < 1e-10);
  next = steps(next, 100, { fire: true });
  assert.equal(next.parry.remaining, 0);
  next = stepGame(next, {}, 0.01);
  assert.ok(stepGame(next, { fire: true }, 0.01).parry.remaining > 0);
});

test('release/repress cannot bypass 0.9 s cooldown, which survives damage', () => {
  let state = stepGame(setup(), { fire: true }, 0.01);
  state = steps(state, 20);
  state = stepGame(state, { fire: true }, 0.01);
  assert.ok(state.parry.remaining < 1e-10);
  state = steps(state, 68);
  const cooldown = state.parry.cooldown;
  assert.ok(cooldown < 1e-10);
  state = stepGame(state, { fire: true }, 0.01);
  state.asteroids = [{ id: 99, x: state.ship.x, y: state.ship.y, size: 1, vx: 0, vy: 0, angle: 0, spin: 0 }];
  state = stepGame(state, {}, 0.01);
  assert.equal(state.lives, 2); assert.equal(state.parry.remaining, 0);
  assert.ok(state.parry.cooldown > 0.87);
});

test('boundary 42 px and inside damage radius are intercepted before damage', () => {
  for (const distance of [42, 16, 0]) {
    const state = setup(); state.enemyBullets = [shot(101, state.ship.x + distance, state.ship.y)];
    const next = stepGame(state, { fire: true }, 0.01);
    assert.equal(next.lives, 3); assert.equal(next.enemyBullets.length, 0);
    assert.equal(next.parry.reflected.length, 1);
    assert.ok(Math.abs(Math.hypot(next.parry.reflected[0].vx, next.parry.reflected[0].vy) - 650) < 1e-8);
    assert.ok(next.parry.reflected[0].ttl <= 2);
  }
});

test('swept interception handles a shot crossing the entire circle and moving ship', () => {
  for (const moving of [false, true]) {
    const state = setup(); state.ship.vx = moving ? 300 : 0;
    state.enemyBullets = [shot(101, state.ship.x - 60, state.ship.y, 3000)];
    const next = stepGame(state, { fire: true }, 0.05);
    assert.equal(next.parry.reflected.length, 1); assert.equal(next.enemyBullets.length, 0);
    assert.equal(next.lives, 3);
  }
});

test('sweep clips the active window; a later arrival damages the ship', () => {
  const state = setup(); state.parry.remaining = 0.005; state.parry.cooldown = 0.5;
  state.enemyBullets = [shot(101, state.ship.x - 60, state.ship.y, 1000)];
  const next = stepGame(state, {}, 0.05);
  assert.equal(next.parry.reflected.length, 0); assert.equal(next.lives, 2);
});

test('unshielded bullets hurt and repeated bullet IDs are removed once', () => {
  const state = setup(); state.enemyBullets = [shot(101, state.ship.x, state.ship.y)];
  assert.equal(stepGame(state, {}, 0.01).lives, 2);
  let next = stepGame(state, { fire: true }, 0.01);
  next = stepGame(next, { fire: true }, 0.01);
  assert.equal(next.parry.reflected.length, 1);
});

test('interception splits ship wrap without a phantom sweep across the arena', () => {
  const state = setup(); state.ship.x = WORLD.width - 2; state.ship.vx = 300;
  state.enemyBullets = [shot(101, 5, state.ship.y), shot(102, 480, state.ship.y)];
  const next = stepGame(state, { fire: true }, 0.05);
  assert.equal(next.parry.reflected.length, 1);
  assert.deepEqual(next.enemyBullets.map(s => s.id), [102]);
});

test('shield does not reach an enemy through the opposite edge before wrap', () => {
  const state = setup(); state.ship.x = 2;
  state.enemyBullets = [shot(101, WORLD.width - 2, state.ship.y)];
  const next = stepGame(state, { fire: true }, 0.01);
  assert.equal(next.parry.reflected.length, 0);
});

test('leading a moving UFO actually hits at range 400 with vx 110', () => {
  let state = setup(); state.ship.x = 300; state.ship.y = 400;
  state.ufo = { id: 90, x: 300, y: 0, vx: 110, cooldown: 10 };
  state.enemyBullets = [shot(101, 300, 400)];
  state = stepGame(state, { fire: true }, 0.01);
  const velocity = state.parry.reflected[0]; assert.ok(velocity.vx > 90);
  state = steps(state, 80);
  assert.equal(state.ufo, null); assert.equal(state.score, 200);
  assert.equal(state.parry.returned, 1);
});

test('no target, offscreen target and no positive solution use finite forward shot', () => {
  for (const ufo of [null, { x: -1, y: 100, vx: 110 }, { x: 800, y: 400, vx: 1000 }, { x: 800, y: 400, vx: 650 }]) {
    const v = reflectedVelocity({ x: 400, y: 400 }, ufo, Math.PI / 2);
    assert.ok(Math.abs(v.vx) < 1e-8); assert.equal(v.vy, 650);
  }
});

test('reflected shots have finite lifetime, leave edges and ignore rocks and ship', () => {
  let state = setup(); state.ufo = null; state.ufoCountdown = 10;
  state.parry.reflected = [shot(101, state.ship.x, state.ship.y, 650)];
  state.ship.invulnerable = 10;
  state.asteroids = [{ id: 102, x: state.ship.x + 6.5, y: state.ship.y, size: 3, vx: 0, vy: 0, angle: 0, spin: 0 }];
  state = stepGame(state, {}, 0.01);
  assert.equal(state.asteroids.length, 1); assert.equal(state.destroyed, 0); assert.equal(state.lives, 3);
  state.parry.reflected = [shot(103, WORLD.width - 1, 200, 650)];
  state = stepGame(state, {}, 0.01); assert.equal(state.parry.reflected.length, 0);
  state.parry.reflected = [{ ...shot(104, 100, 200), ttl: 0.005 }];
  assert.equal(stepGame(state, {}, 0.01).parry.reflected.length, 0);
});

test('one UFO counts once, two returns win, and restart resets all mission state', () => {
  let state = setup(); state.parry.returned = 1;
  state.parry.reflected = [shot(101, 100, 100), shot(102, 100, 100)];
  state = stepGame(state, {}, 0.01);
  assert.equal(state.parry.returned, 2); assert.equal(state.score, 200); assert.equal(state.status, 'won');
  assert.equal(stepGame(state, { fire: true }), state);
  assert.deepEqual(createGame(state.settings), createGame(mission));
});

test('last life and exact timeout outrank the second return', () => {
  for (const loss of ['time', 'life']) {
    const state = setup(); state.parry.returned = 1;
    state.parry.reflected = [shot(101, 100, 100)];
    if (loss === 'time') state.elapsed = 59.99;
    else { state.lives = 1; state.enemyBullets = [shot(102, state.ship.x, state.ship.y)]; }
    const next = stepGame(state, {}, 0.01);
    assert.equal(next.status, 'gameover'); assert.equal(next.parry.returned, 2);
    if (loss === 'time') assert.equal(next.elapsed, 60);
  }
});

test('no extra waves, no early clear victory and no parry state in old modes', () => {
  let state = setup(); state.ufo = null; state.ufoCountdown = 100;
  state = steps(state, 100);
  assert.equal(state.wave, 1); assert.equal(state.asteroids.length, 0); assert.equal(state.status, 'playing');
  assert.equal(createGame().parry, undefined);
  assert.throws(() => createGame({ mode: 'parry-duel' }));
  assert.throws(() => createGame({ mode: 'asteroid-escape', ufoEnabled: true }));
});

// Complete mission from its actual preset using only legal inputs: no scene edits,
// invulnerability, teleporting, injected bullets or progress shortcuts.
function duelControls(state) {
  const incoming = state.enemyBullets.some(shot => {
    const dx = shot.x - state.ship.x, dy = shot.y - state.ship.y;
    const distance = Math.hypot(dx, dy);
    return distance < PARRY.radius + 25 && dx * shot.vx + dy * shot.vy < 0;
  });
  return { fire: incoming && !state.parry.held && state.parry.cooldown < 1e-10 };
}

test('gameplay proof: two real UFOs defeated from initial preset using only input', () => {
  let state = createGame(mission);
  let activations = 0;
  for (let i = 0; i < 3601 && state.status === 'playing'; i++) {
    const input = duelControls(state); activations += Number(input.fire);
    state = stepGame(state, input, 1 / 60);
  }
  assert.equal(state.status, 'won'); assert.equal(state.parry.returned, 2);
  assert.equal(state.score, 400); assert.ok(state.lives > 0); assert.ok(state.elapsed < 60);
  assert.ok(activations >= 2);
});
