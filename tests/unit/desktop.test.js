import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, stepGame, WORLD } from '../../src/game/core.js';
import { DESKTOP, bossButton, windowOffset } from '../../src/game/desktop.js';

const preset = JSON.parse(readFileSync(new URL('../../src/missions/presets/desktop-chaos.json', import.meta.url)));
const windowAt = (id, x, y) => ({ id, x, y, vx: 0, vy: 0, size: 3, angle: 0, spin: 0 });
const shotAt = (id, x, y) => ({ id, x, y, vx: 0, vy: 0, ttl: 1 });
function scene() {
  const state = createGame(preset);
  state.asteroids = [windowAt(100, 200, 150)];
  state.nextId = 200;
  return state;
}
function bossScene() {
  const state = scene();
  state.desktop.closed = DESKTOP.windowsRequired;
  return stepGame(state, {}, 1 / 60);
}

test('desktop mode stays isolated and restart restores the exact initial state', () => {
  const initial = createGame(preset);
  assert.equal(initial.desktop.phase, 'windows');
  assert.equal(initial.asteroids.length, preset.asteroidCount);
  assert.equal(createGame().desktop, undefined);
  const next = stepGame(initial, { fire: true, dash: true }, 1 / 60);
  assert.notDeepEqual(next, initial);
  assert.deepEqual(createGame(preset), initial);
  assert.equal(initial.desktop.shortcutCooldown, 0);
});

test('a close-button hit ends the whole process once, including across wrapped edges', () => {
  for (const x of [200, WORLD.width - 20]) {
    const state = scene();
    state.asteroids = [windowAt(100, x, 150)];
    state.bullets = [shotAt(101, (x + 41) % WORLD.width, 127), shotAt(102, (x + 41) % WORLD.width, 127)];
    const next = stepGame(state, {}, 1 / 60);
    assert.equal(next.asteroids.length, 0);
    assert.equal(next.desktop.closed, 1);
    assert.equal(next.desktop.directCloses, 1);
    assert.equal(next.score, 150);
    assert.equal(next.destroyed, 1);
    assert.equal(next.bullets.length, 1);
  }
});

test('body hits need three bullets and never split a window into asteroid fragments', () => {
  let state = scene();
  for (let hit = 1; hit <= 3; hit++) {
    state.bullets = [shotAt(state.nextId++, 200, 150)];
    state = stepGame(state, {}, 1 / 60);
    assert.equal(state.desktop.closed, hit === 3 ? 1 : 0);
    assert.equal(state.asteroids.length, hit === 3 ? 0 : 1);
  }
  assert.equal(state.score, 75);
  assert.equal(state.desktop.directCloses, 0);
});

test('overlapping windows receive shots in the same front-to-back order as their drawing', () => {
  for (const shift of [0, 520]) {
    const x = value => (value + shift) % WORLD.width;
    const state = scene();
    state.asteroids = [windowAt(100, x(440), 300), windowAt(101, x(400), 300)];
    state.bullets = [shotAt(102, x(438), 278)];
    const closed = stepGame(state, {}, 1 / 60);
    assert.deepEqual(closed.asteroids.map(rock => rock.id), [100]);
    assert.equal(closed.asteroids[0].desktopHits, undefined);
    assert.equal(closed.desktop.directCloses, 1);
    assert.equal(closed.score, 150);

    // Reverse the drawing order: the same position is now the top window's body,
    // so it must absorb the shot instead of activating the covered close button.
    state.asteroids.reverse();
    const covered = stepGame(state, {}, 1 / 60);
    assert.equal(covered.asteroids.length, 2);
    assert.equal(covered.asteroids[0].desktopHits, undefined);
    assert.equal(covered.asteroids[1].desktopHits, 1);
    assert.equal(covered.desktop.directCloses, 0);
    assert.equal(covered.score, 0);
  }
});

test('force quit uses toroidal distance, gives protection and needs release plus cooldown', () => {
  let state = scene();
  state.ship.x = 5;
  state.asteroids = [windowAt(100, WORLD.width - 30, state.ship.y), windowAt(101, 300, 150)];
  state = stepGame(state, { dash: true }, 1 / 60);
  assert.equal(state.desktop.closed, 1);
  assert.equal(state.asteroids.length, 1);
  assert.equal(state.lives, 3);
  assert.ok(state.ship.invulnerable > 0);
  const count = state.desktop.closed;
  state.desktop.shortcutCooldown = 0.01;
  state.asteroids.push(windowAt(102, 20, state.ship.y));
  state = stepGame(state, { dash: true }, 0.05);
  assert.equal(state.desktop.closed, count);
  state = stepGame(state, { dash: false }, 1 / 60);
  state = stepGame(state, { dash: true }, 1 / 60);
  assert.equal(state.desktop.closed, count + 1);
});

test('empty desktops replenish without legacy waves, with a bounded population', () => {
  let state = scene();
  state.asteroids = [];
  state.spawnCountdown = 0;
  state = stepGame(state, {}, 1 / 60);
  assert.equal(state.wave, 1);
  assert.equal(state.status, 'playing');
  assert.equal(state.asteroids.length, 1);
  state.ship.invulnerable = 100;
  for (let frame = 0; frame < 900; frame++) state = stepGame(state, {}, 0.05);
  assert.ok(state.asteroids.length <= 8);
});

test('twelve closed windows summon the task manager and clear leftover windows and shots', () => {
  const state = bossScene();
  assert.equal(state.desktop.phase, 'boss');
  assert.equal(state.desktop.boss.health, DESKTOP.bossHealth);
  assert.equal(state.asteroids.length, 0);
  assert.equal(state.bullets.length, 0);
});

test('boss armor consumes hits; the exposed finish button takes damage once per shot', () => {
  let state = bossScene();
  const boss = state.desktop.boss;
  state.bullets = [shotAt(201, boss.x - 100, boss.y)];
  state = stepGame(state, {}, 1 / 60);
  assert.equal(state.desktop.boss.health, DESKTOP.bossHealth);
  assert.equal(state.bullets.length, 0);
  const button = bossButton(state.desktop.boss);
  state.bullets = [shotAt(202, button.x, button.y)];
  state = stepGame(state, {}, 1 / 60);
  assert.equal(state.desktop.boss.health, DESKTOP.bossHealth - 1);
  assert.equal(state.score, 100);
  state.desktop.beam = { x: 100, age: -1 };
  const blocked = bossButton(state.desktop.boss);
  state.bullets = [shotAt(203, blocked.x, blocked.y)];
  state = stepGame(state, {}, 1 / 60);
  assert.equal(state.desktop.boss.health, DESKTOP.bossHealth - 1);
});

test('a scan warns before damaging; protection prevents repeated losses', () => {
  let state = bossScene();
  state.desktop.beamCountdown = 0;
  state = stepGame(state, {}, 1 / 60);
  assert.ok(state.desktop.beam.age < 0);
  assert.equal(state.lives, 3);
  state.desktop.beam.age = -0.01;
  state = stepGame(state, {}, 1 / 60);
  assert.equal(state.lives, 2);
  state = stepGame(state, {}, 1 / 60);
  assert.equal(state.lives, 2);
});

test('a final-life collision or timeout wins over defeating the boss on that tick', () => {
  for (const reason of ['collision', 'timeout']) {
    const state = bossScene();
    state.desktop.boss.health = 1;
    const button = bossButton(state.desktop.boss);
    state.bullets = [shotAt(201, button.x, button.y)];
    if (reason === 'collision') {
      state.ship.x = state.desktop.boss.x; state.ship.y = state.desktop.boss.y;
      state.lives = 1;
    } else state.elapsed = state.settings.durationSeconds - 0.001;
    const lost = stepGame(state, {}, 1 / 60);
    assert.equal(lost.status, 'gameover');
    assert.equal(lost.score, 100);
    if (reason === 'timeout') assert.equal(lost.desktop.reason, 'timeout');
    assert.deepEqual(stepGame(lost, { fire: true }, 0.05), lost);
  }
});

test('desktop trajectories are deterministic and do not mutate the previous state', () => {
  let a = createGame(preset), b = createGame(preset);
  const initial = structuredClone(a);
  for (let frame = 0; frame < 300; frame++) {
    const input = { fire: true, right: frame % 90 < 30, thrust: frame % 120 < 20, dash: frame % 80 === 0 };
    a = stepGame(a, input, 1 / 60); b = stepGame(b, input, 1 / 60);
  }
  assert.deepEqual(a, b);
  assert.deepEqual(createGame(preset), initial);
});

test('the checked-in mission is winnable using only normal flight inputs', () => {
  // This pilot aims at visible targets. It never edits the game state or grants protection.
  let state = createGame(preset);
  for (let frame = 0; frame < 7200 && state.status === 'playing'; frame++) {
    const desktop = state.desktop;
    const targets = desktop.boss
      ? [{ ...bossButton(desktop.boss), vx: Math.cos(state.elapsed * 0.65) * 117, vy: 0 }]
      : state.asteroids.map(rock => ({ ...rock, x: rock.x + 41, y: rock.y - 23 }));
    targets.sort((a, b) => Math.hypot(...Object.values(windowOffset(a, state.ship))) - Math.hypot(...Object.values(windowOffset(b, state.ship))));
    const target = targets[0] || { x: 480, y: 50, vx: 0, vy: 0 };
    const offset = windowOffset(target, state.ship);
    const travel = Math.hypot(offset.x, offset.y) / 550;
    const angle = Math.atan2(offset.y + (target.vy - state.ship.vy) * travel, offset.x + (target.vx - state.ship.vx) * travel);
    const turn = Math.atan2(Math.sin(angle - state.ship.angle), Math.cos(angle - state.ship.angle));
    const nearest = state.asteroids.reduce((distance, rock) => Math.min(distance, Math.hypot(...Object.values(windowOffset(rock, state.ship)))), Infinity);
    state = stepGame(state, { left: turn < -0.025, right: turn > 0.025, fire: Math.abs(turn) < 0.16,
      dash: nearest < 165 && desktop.shortcutCooldown === 0,
      thrust: nearest < 110 && desktop.shortcutCooldown > 1 }, 1 / 60);
  }
  assert.equal(state.status, 'won');
  assert.equal(state.desktop.closed, 12);
  assert.ok(state.desktop.directCloses > 0);
  assert.equal(state.desktop.boss.health, 0);
  assert.ok(state.lives > 0);
  assert.equal(stepGame(state, { fire: true }, 1 / 60), state);
});
