import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, stepGame } from '../../src/game/core.js';
import { WORLD } from '../../src/game/world.js';
import { ENDLESS_MODE, learnSkill, nextEndlessWave } from '../../src/game/endless.js';

const create = () => createGame({ mode: ENDLESS_MODE, seed: 90421, asteroidCount: 3, asteroidSpeed: 0.85 });
const run = (state, seconds, input = {}) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) state = stepGame(state, input);
  return state;
};
function bossFight() {
  const state = create(); state.asteroids = [];
  return run(stepGame(state), 2.5);
}
const rock = (state, x = state.ship.x, y = state.ship.y) => ({ id: state.nextId++, x, y, vx: 0, vy: 0, size: 1, angle: 0, spin: 0 });
function killBoss(state) {
  // Real player-projectile collision, rather than setting HP to zero.
  state.bullets = Array.from({ length: state.endless.boss.hp }, () => ({
    id: state.nextId++, x: state.endless.boss.x, y: state.endless.boss.y, vx: 0, vy: 0, ttl: 1,
  }));
  return stepGame(state);
}

test('endless starts with HP and three skill points; ordinary modes keep their contracts', () => {
  const state = create();
  assert.equal(state.ship.health, 3); assert.equal(state.endless.points, 3);
  assert.equal(state.asteroids.length, 3); assert.equal(state.endless.phase, 'rocks');
  assert.equal(createGame().endless, undefined); assert.equal(createGame().ship.health, undefined);
});

test('skill tree enforces prerequisites, budget, max rank and immutable purchases', () => {
  const initial = create();
  assert.equal(learnSkill(initial, 'plasma', 2), initial);
  assert.equal(learnSkill(initial, 'missing', 1), initial);
  assert.equal(learnSkill(initial, '__proto__', 1), initial);
  let state = learnSkill(initial, 'plasma', 1);
  assert.equal(initial.endless.skills.plasma, 0); assert.equal(initial.endless.points, 3);
  state = learnSkill(learnSkill(state, 'plasma', 2), 'plasma', 3);
  assert.equal(state.endless.points, 0); assert.equal(state.endless.skills.plasma, 3);
  assert.equal(learnSkill(state, 'regen', 1), state);
  state.endless.points = 1;
  assert.equal(learnSkill(state, 'plasma', 4), state);
  assert.equal(learnSkill(state, 'plasma', 1), state);
});

test('larger plasma changes projectile damage and the actual asteroid hit radius across a seam', () => {
  let state = learnSkill(create(), 'plasma', 1);
  state = stepGame(state, { fire: true });
  assert.equal(state.bullets[0].radius, 5.5); assert.equal(state.bullets[0].damage, 2);
  state.asteroids = [rock(state, WORLD.width - 2, 100)];
  state.bullets = [{ id: state.nextId++, x: 21, y: 100, vx: 0, vy: 0, ttl: 1, radius: 11.5, damage: 4 }];
  const next = stepGame(state);
  assert.equal(next.asteroids.length, 0); assert.equal(next.score, 100);
});

test('asteroid impacts remove HP before lives, repeated contact is protected, respawn restores HP', () => {
  let state = create(); state.asteroids = [rock(state)];
  state = stepGame(state);
  assert.equal(state.ship.health, 2); assert.equal(state.lives, 3);
  assert.equal(stepGame(state).ship.health, 2);
  for (let i = 0; i < 2; i++) { state.ship.invulnerable = 0; state = stepGame(state); }
  assert.equal(state.lives, 2); assert.equal(state.ship.health, 3);
});

test('regeneration obeys game time, caps HP and cannot resurrect an ended run', () => {
  let state = learnSkill(create(), 'regen', 1);
  state.ship.health = 1; state.ship.invulnerable = 100;
  state = run(state, 11.9); assert.equal(state.ship.health, 1);
  state = run(state, 0.1); assert.equal(state.ship.health, 2);
  assert.ok(state.endless.effects.some(fx => fx.kind === 'heal'));
  state = run(state, 24); assert.equal(state.ship.health, 3);
  state.status = 'gameover'; state.ship.health = 0;
  assert.equal(stepGame(state), state);
});

test('phase armour prevents damage, expires and requires cooldown AND a fresh press', () => {
  let state = learnSkill(create(), 'shield', 1); state.asteroids = [rock(state)];
  state = stepGame(state, { dash: true });
  assert.equal(state.ship.health, 3); assert.equal(state.endless.shieldTime, 1.5);
  state = run(state, 1.6, { dash: true });
  assert.equal(state.endless.shieldTime, 0); assert.equal(state.ship.health, 2);
  state.asteroids = [rock(state, 70, 70)]; state.ship.invulnerable = 100;
  state = run(state, 15, { dash: true });
  assert.equal(state.endless.shieldTime, 0);
  state = stepGame(state, { dash: false }); state = stepGame(state, { dash: true });
  assert.equal(state.endless.shieldTime, 1.5);
});

test('clearing every fragment summons a telegraphed boss instead of starting another wave', () => {
  let state = create(); state.asteroids = [rock(state, 70, 70)];
  state = stepGame(state); assert.equal(state.endless.phase, 'rocks');
  state.asteroids = []; state = stepGame(state);
  assert.equal(state.endless.phase, 'arrival'); assert.equal(state.wave, 1);
  state = run(state, 2); assert.equal(state.endless.projectiles.length, 0);
  state = run(state, 0.5); assert.equal(state.endless.phase, 'boss');
  state = run(state, 1.1); assert.ok(state.endless.boss.windup > 0);
  assert.equal(state.endless.projectiles.length, 0);
  state = run(state, 1); assert.ok(state.endless.projectiles.length > 0);
});

test('boss attacks have a fixed aim, fan/ring/beam patterns, and moving away dodges a shot', () => {
  const initial = bossFight();
  initial.endless.boss.cooldown = 0;
  const warning = stepGame(initial);
  const aim = warning.endless.boss.aim;
  const moved = structuredClone(warning); moved.ship.x = 100;
  const firing = run(moved, 1);
  assert.equal(firing.endless.boss.aim, aim);
  assert.ok(firing.endless.projectiles.length >= 3);
  for (const index of [1, 2]) {
    const state = bossFight(); state.endless.boss.attackIndex = index; state.endless.boss.cooldown = 0;
    const result = run(state, 1.1);
    if (index === 1) assert.ok(result.endless.projectiles.length >= 12);
    else assert.ok(result.endless.beams.length > 0);
  }
  let hit = bossFight(); hit.endless.boss.cooldown = 99;
  hit.endless.projectiles = [{ x: hit.ship.x, y: hit.ship.y - 40, vx: 0, vy: 200, ttl: 3, radius: 6 }];
  const dodge = structuredClone(hit); dodge.ship.x += 100;
  assert.equal(run(hit, 0.3).ship.health, 2);
  assert.equal(run(dodge, 0.3).ship.health, 3);
});

test('boss death awards once, upgrade freezes the world, next wave is larger and faster', () => {
  const initial = create();
  let state = killBoss(bossFight());
  assert.equal(state.endless.phase, 'victory'); assert.equal(state.endless.points, 5);
  assert.equal(state.score, 500); assert.equal(state.endless.defeated, 1);
  state = run(state, 2);
  assert.equal(state.endless.phase, 'upgrade'); assert.equal(stepGame(state), state);
  const next = nextEndlessWave(state);
  assert.equal(state.wave, 1); assert.equal(next.wave, 2); assert.equal(next.asteroids.length, 4);
  assert.equal(next.endless.points, 5); assert.equal(next.status, 'playing');
  assert.ok(next.ship.invulnerable > 0); assert.equal(next.endless.projectiles.length, 0);
  // Reuse initial RNG to compare the speed factor rather than random trajectories.
  const firstSpeed = Math.hypot(initial.asteroids[0].vx, initial.asteroids[0].vy);
  const later = createGame({ ...initial.settings, seed: initial.settings.seed });
  later.wave = 6; later.asteroids = []; later.endless.phase = 'upgrade';
  assert.ok(nextEndlessWave(later).asteroids.every(r => Math.hypot(r.vx, r.vy) > firstSpeed));
});

test('fatal impact wins over simultaneous boss defeat; terminal updates and purchases freeze', () => {
  let state = bossFight(); state.ship.health = 1; state.lives = 1;
  state.endless.boss.cooldown = 99;
  state.endless.projectiles = [{ x: state.ship.x, y: state.ship.y, vx: 0, vy: 0, ttl: 1, radius: 6 }];
  state = killBoss(state);
  assert.equal(state.status, 'gameover'); assert.equal(state.endless.defeated, 0);
  assert.equal(state.score, 0); assert.equal(stepGame(state), state);
  assert.equal(learnSkill(state, 'regen', 1), state);
});

test('boss swept collisions do not tunnel or invent hits while the ship wraps', () => {
  let state = bossFight(); state.ship.x = 2; state.ship.y = 500; state.ship.vx = -300;
  state.endless.boss.cooldown = 99;
  state.endless.projectiles = [{ x: 480, y: 500, vx: 0, vy: 0, ttl: 1, radius: 6 }];
  let next = stepGame(state); assert.equal(next.ship.health, 3); assert.ok(next.ship.x > 900);
  state.endless.projectiles = [{ x: WORLD.width - 3, y: 500, vx: 0, vy: 0, ttl: 1, radius: 6 }];
  next = stepGame(state); assert.equal(next.ship.health, 2);
  state = bossFight(); state.endless.boss.cooldown = 99;
  state.endless.projectiles = [{ x: state.ship.x - 50, y: state.ship.y, vx: 2000, vy: 0, ttl: 1, radius: 6 }];
  assert.equal(stepGame(state, {}, 0.05).ship.health, 2);
});

test('boss projectiles cannot hit a stationary ship through the opposite arena edge', () => {
  for (const [x, y, sx, sy, vx, vy] of [
    [22, 130, 969, 130, 187, 0], // Reported fully offscreen projectile.
    [22, 130, 950, 130, 187, 0], // Reviewer's visible control projectile.
    [2, 500, 957, 500, 0, 0],
    [958, 500, 3, 500, 0, 0],
    [100, 2, 100, 637, 0, 0],
    [100, 618, 100, -9, 0, -187],
    [2, 2, 957, 637, 0, 0],
  ]) {
    const state = bossFight();
    Object.assign(state.ship, { x, y, vx: 0, vy: 0 });
    state.endless.boss.cooldown = 99;
    state.endless.projectiles = [{ x: sx, y: sy, vx, vy, ttl: 3, radius: 6 }];
    assert.equal(stepGame(state).ship.health, 3, `ship (${x}, ${y}), projectile (${sx}, ${sy})`);
  }
});

test('boss collisions follow both visible parts of real wraps, including corners', () => {
  for (const [x, y, vx, vy, sx, sy] of [
    [2, 500, -300, 0, 957, 500],
    [958, 500, 300, 0, 3, 500],
    [100, 2, 0, -300, 100, 637],
    [100, 638, 0, 300, 100, 3],
    [2, 2, -230, -230, 957, 637],
    [2, 500, -300, 0, 5, 500], // Contact before crossing still counts.
  ]) {
    const state = bossFight(); Object.assign(state.ship, { x, y, vx, vy });
    state.endless.boss.cooldown = 99;
    state.endless.projectiles = [{ x: sx, y: sy, vx: 0, vy: 0, ttl: 3, radius: 6 }];
    assert.equal(stepGame(state).ship.health, 2, `real wrap from (${x}, ${y})`);
  }
});

test('a boss shot that has left the arena or expired cannot hit later in the same step', () => {
  const state = bossFight();
  Object.assign(state.ship, { x: 958, y: 500, vx: 300, vy: 0 });
  state.endless.boss.cooldown = 99;
  // The shot disappears on the left before the ship transfers from the right.
  state.endless.projectiles = [{ x: 5, y: 500, vx: -2000, vy: 0, ttl: 3, radius: 6 }];
  const next = stepGame(state);
  assert.ok(next.ship.x < 10); assert.equal(next.ship.health, 3);
  assert.equal(next.endless.projectiles.length, 0);
  Object.assign(state.ship, { x: 480, y: 500, vx: 0, vy: 0 });
  state.endless.projectiles = [{ x: 430, y: 500, vx: 2000, vy: 0, ttl: 0.005, radius: 6 }];
  assert.equal(stepGame(state, {}, 0.05).ship.health, 3);
});

test('multiple complete cycles stay endless, retain upgrades, scale boss HP and reset cleanly', () => {
  let state = learnSkill(create(), 'shield', 1);
  for (let cycle = 1; cycle <= 4; cycle++) {
    state.asteroids = []; state = run(stepGame(state), 2.5);
    assert.equal(state.endless.boss.maxHp, 12 + cycle * 6);
    state = run(killBoss(state), 2); state = nextEndlessWave(state);
    assert.equal(state.wave, cycle + 1); assert.equal(state.status, 'playing');
    assert.equal(state.endless.skills.shield, 1);
  }
  assert.deepEqual(create(), create()); assert.equal(create().endless.defeated, 0);
});

test('endless remains deterministic without changing input or depending on a browser', () => {
  const initial = learnSkill(create(), 'plasma', 1), snapshot = structuredClone(initial);
  assert.deepEqual(run(initial, 12, { fire: true, right: true, thrust: true }), run(initial, 12, { fire: true, right: true, thrust: true }));
  assert.deepEqual(initial, snapshot);
});

test('the actual first wave and boss can be beaten with ordinary controls and earned skills', () => {
  let state = create();
  for (const key of ['plasma', 'regen', 'shield']) state = learnSkill(state, key, 1);
  for (let frame = 0; frame < 7200 && state.status === 'playing' && state.wave === 1; frame++) {
    if (state.endless.phase === 'upgrade') { state = nextEndlessWave(state); continue; }
    const pointer = state.endless.phase === 'boss' ? state.endless.boss
      : state.asteroids.reduce((a, b) => Math.hypot(b.x - state.ship.x, b.y - state.ship.y)
        < Math.hypot(a.x - state.ship.x, a.y - state.ship.y) ? b : a, state.asteroids[0]);
    state = stepGame(state, { pointer, fire: true, thrust: frame % 270 < 65, dash: frame % 1000 === 0 });
  }
  assert.equal(state.status, 'playing'); assert.equal(state.wave, 2);
  assert.equal(state.endless.defeated, 1); assert.equal(state.score, 2060);
});
