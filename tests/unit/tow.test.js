import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, stepGame, toroidalDistance } from '../../src/game/core.js';
import { readFileSync } from 'node:fs';
import { wrap, WORLD } from '../../src/game/world.js';
import { TOW, towDelta } from '../../src/game/tow.js';

const settings = { mode: 'space-tow', seed: 901, asteroidCount: 2, asteroidSpeed: 0.45, durationSeconds: 90 };
const scene = () => { const s = createGame(settings); s.asteroids = []; return s; };
const rock = (id, x, y) => ({ id, x, y, size: 3, vx: 0, vy: 0, angle: 0, spin: 0 });
const cargoAt = (s, x, y, extra = {}) => ({ ...s.tow.cargo[0], x, y, ...extra });

test('tow starts and respawns in the dock, has safe cargo and deterministic dense fallback', () => {
  for (const seed of [0, 1, 17, 121, 199, 901]) {
    for (const asteroidCount of [2, 30]) {
      const s = createGame({ ...settings, seed, asteroidCount });
      assert.deepEqual(s, createGame(s.settings));
      assert.equal(s.ship.x, TOW.dock.x);
      assert.equal(s.asteroids.length, asteroidCount);
      assert.deepEqual(s.tow.cargo.map(c => [c.x, c.y, c.hp]), [[720, 160, 3], [780, 320, 3], [720, 480, 3]]);
      for (const r of s.asteroids) {
        assert.ok(toroidalDistance(r, s.ship) >= 180);
        assert.ok(s.tow.cargo.every(c => toroidalDistance(r, c) >= 82));
        assert.ok(s.asteroids.every(other => r.id === other.id || toroidalDistance(r, other) >= 96));
      }
    }
  }
});

test('E chooses the closest cargo with ID tie-break, releases once and requires a new press', () => {
  let s = scene(); s.ship.x = 400; s.ship.y = 100;
  s.tow.cargo = [cargoAt(s, 500, 100, { id: 20 }), cargoAt(s, 300, 100, { id: 10 })];
  s = stepGame(s, { tow: true });
  assert.equal(s.tow.tetherId, 10);
  s = stepGame(s, { tow: true }); assert.equal(s.tow.tetherId, 10);
  s = stepGame(s, {}); s = stepGame(s, { tow: true });
  assert.equal(s.tow.tetherId, null);
  s = stepGame(s, { tow: true }); assert.equal(s.tow.tetherId, null);
  s = stepGame(s, {}); s.tow.cargo.forEach(c => { c.x = 700; });
  s = stepGame(s, { tow: true }); assert.equal(s.tow.tetherId, null);
});

test('spring handles slack and zero distance without NaN, and limits acceleration and speed', () => {
  const s = scene(); s.ship.x = 400; s.ship.y = 100;
  s.tow.cargo = [cargoAt(s, 400, 100)]; s.tow.tetherId = s.tow.cargo[0].id;
  const same = stepGame(s, {}, 0.05);
  assert.equal(same.tow.cargo[0].vx, 0);
  assert.equal(same.tow.cargo[0].vy, 0);
  s.tow.cargo[0].x = 220;
  const pulled = stepGame(s, {}, 0.05).tow.cargo[0];
  assert.ok(Math.abs(pulled.vx - 15) < 1e-9);
  s.tow.cargo[0].vx = 1000;
  const limited = stepGame(s, {}, 0.05).tow.cargo[0];
  assert.ok(Math.hypot(limited.vx, limited.vy) <= 240 + 1e-9);
});

test('free cargo damps and wraps; shortest tether crosses both corner seams without breaking', () => {
  let s = scene(); s.ship.x = 5; s.ship.y = 5;
  s.tow.cargo = [cargoAt(s, 955, 635, { vx: 200, vy: 100 })];
  assert.deepEqual(towDelta(s.tow.cargo[0], s.ship), { x: 10, y: 10 });
  s = stepGame(s, { tow: true }, 0.05);
  assert.notEqual(s.tow.tetherId, null);
  assert.ok(s.tow.cargo[0].x < 10 && s.tow.cargo[0].y < 5);
  s = stepGame(s, {}, 0.05);
  s = stepGame(s, { tow: true }, 0.05);
  const vx = s.tow.cargo[0].vx;
  const next = stepGame(s, {}, 0.05);
  assert.ok(Math.abs(next.tow.cargo[0].vx - vx * Math.exp(-0.5 * 0.05)) < 1e-9);
  s.ship.x = 300; s.ship.y = 100; s.ship.vx = s.ship.vy = 0;
  s.tow.cargo[0].x = 109; s.tow.cargo[0].y = 100; s.tow.tetherId = s.tow.cargo[0].id;
  assert.equal(stepGame(s).tow.tetherId, null);
});

test('towing reduces ship thrust to 75% and caps its speed at 240', () => {
  const s = scene(); s.ship.x = 400; s.ship.y = 100; s.ship.angle = 0;
  s.tow.cargo = [cargoAt(s, 400, 100)]; s.tow.tetherId = s.tow.cargo[0].id;
  const moving = stepGame(s, { thrust: true }, 0.05);
  assert.ok(Math.abs(moving.ship.vx - 230 * 0.75 * 0.05 * Math.exp(-0.006)) < 1e-9);
  s.ship.vx = 500;
  assert.ok(stepGame(s).ship.vx <= 240);
});

test('multiple asteroid contacts cost one HP with one-second protection and do not split rocks', () => {
  const s = scene(); s.ship.x = 100; s.ship.y = 100;
  s.tow.cargo = [cargoAt(s, 500, 500)];
  s.asteroids = [rock(100, 500, 500), rock(101, 500, 500)];
  let next = stepGame(s, {}, 0.05);
  assert.equal(next.tow.cargo[0].hp, 2); assert.equal(next.asteroids.length, 2);
  for (let i = 0; i < 19; i++) next = stepGame(next, {}, 0.05);
  assert.equal(next.tow.cargo[0].hp, 2);
  next = stepGame(next, {}, 0.05);
  assert.equal(next.tow.cargo[0].hp, 1);
});

test('destroying any cargo ends the mission before another cargo can be delivered', () => {
  const s = scene(); s.ship.x = 100; s.ship.y = 100;
  s.tow.cargo = [cargoAt(s, 500, 500, { hp: 1 }), cargoAt(s, 160, 320, { id: 999 })];
  s.asteroids = [rock(100, 500, 500)];
  const lost = stepGame(s);
  assert.equal(lost.status, 'gameover'); assert.equal(lost.tow.reason, 'cargo-destroyed');
  assert.equal(lost.tow.deliveredIds.length, 0); assert.equal(lost.score, 0);
});

test('delivery requires position AND speed, rewards once and frees the tether', () => {
  let s = scene();
  s.tow.cargo = [cargoAt(s, 160, 320, { vx: 81 })]; s.tow.tetherId = s.tow.cargo[0].id;
  s = stepGame(s); assert.equal(s.tow.deliveredIds.length, 0);
  s.tow.cargo[0].vx = 0; s.tow.cargo[0].x = 211;
  s = stepGame(s); assert.equal(s.tow.deliveredIds.length, 0);
  s.tow.cargo[0].x = 210;
  s = stepGame(s); assert.equal(s.tow.deliveredIds.length, 1);
  assert.equal(s.score, 300); assert.equal(s.tow.tetherId, null);
  s = stepGame(s); assert.equal(s.score, 300);
  assert.equal(s.status, 'playing'); assert.equal(s.wave, 1);
});

test('all three deliveries win, freeze, and restart restores cargo, seed, time and tether', () => {
  const initial = scene(); initial.tow.cargo.forEach(c => { c.x = 160; c.y = 320; });
  const won = stepGame(initial);
  assert.equal(won.status, 'won'); assert.equal(won.score, 900);
  assert.equal(won.tow.deliveredIds.length, 3); assert.equal(won.tow.cargo.length, 0);
  assert.equal(stepGame(won, { tow: true }), won);
  assert.deepEqual(createGame(won.settings), createGame(settings));
});

test('timeout and last ship damage beat final delivery; respawn keeps cargo progress and HP', () => {
  const s = scene();
  s.tow.cargo = [cargoAt(s, 160, 320)]; s.tow.deliveredIds = [200, 201];
  s.elapsed = 89.99;
  const timed = stepGame(s, {}, 0.05);
  assert.equal(timed.elapsed, 90); assert.equal(timed.status, 'gameover');
  assert.equal(timed.tow.reason, 'timeout'); assert.equal(timed.tow.deliveredIds.length, 2);
  s.elapsed = 0; s.lives = 1; s.asteroids = [rock(100, 160, 320)];
  s.ship.health = 1;
  assert.equal(stepGame(s).status, 'gameover');
  s.lives = 3; s.tow.tetherId = s.tow.cargo[0].id; s.tow.cargo[0].x = 250;
  s.tow.cargo[0].hp = 2;
  const respawned = stepGame(s);
  assert.equal(respawned.lives, 2); assert.equal(respawned.ship.x, 160);
  assert.equal(respawned.ship.invulnerable, 2); assert.equal(respawned.tow.tetherId, null);
  assert.equal(respawned.tow.cargo[0].hp, 2); assert.equal(respawned.tow.deliveredIds.length, 2);

  s.ship.health = 3;
  const damaged = stepGame(s);
  assert.equal(damaged.ship.health, 2); assert.equal(damaged.lives, 3);
  assert.equal(damaged.tow.tetherId, null);
});

test('the actual preset can deliver all cargo using only steering, thrust and E in a continuous run', () => {
  const preset = JSON.parse(readFileSync(new URL('../../src/missions/presets/space-tow.json', import.meta.url)));
  let s = createGame(preset);
  const distance = (a, b) => { const d = towDelta(a, b); return Math.hypot(d.x, d.y); };
  for (let frame = 0; frame < 5400 && s.status === 'playing'; frame++) {
    const attached = s.tow.tetherId !== null;
    const target = s.tow.cargo.find(c => c.id === s.tow.tetherId)
      || s.tow.cargo.toSorted((a, b) => distance(s.ship, a) - distance(s.ship, b))[0];
    const toDock = towDelta(target, TOW.dock);
    const dockDistance = Math.max(1e-9, Math.hypot(toDock.x, toDock.y));
    // Approach slowly from the dock side; then fly past the dock to pull cargo in.
    const origin = attached ? TOW.dock : target;
    const offset = attached ? 100 : 80;
    const goal = { x: wrap(origin.x + toDock.x / dockDistance * offset, WORLD.width),
      y: wrap(origin.y + toDock.y / dockDistance * offset, WORLD.height) };
    const delta = towDelta(s.ship, goal), length = Math.hypot(delta.x, delta.y);
    const speed = Math.min(attached ? 70 : 150, length * 0.9);
    const ax = (length ? delta.x / length * speed : 0) - s.ship.vx;
    const ay = (length ? delta.y / length * speed : 0) - s.ship.vy;
    const angle = Math.atan2(ay, ax) - s.ship.angle;
    const error = Math.atan2(Math.sin(angle), Math.cos(angle));
    s = stepGame(s, {
      left: error < -0.04, right: error > 0.04,
      thrust: Math.abs(error) < 0.25 && Math.hypot(ax, ay) > 5,
      tow: !attached && !s.tow.pressed && distance(s.ship, target) < 108
        && Math.hypot(s.ship.vx, s.ship.vy) < 35,
    });
  }
  assert.equal(s.status, 'won'); assert.equal(s.score, 900);
  assert.equal(s.tow.deliveredIds.length, 3); assert.equal(s.lives, 3);
  assert.ok(s.elapsed < 30);
});

test('tow trajectory is immutable and deterministic; ordinary modes never receive cargo state', () => {
  let a = createGame(settings), b = createGame(settings);
  const saved = structuredClone(a), initial = a;
  for (let i = 0; i < 900; i++) {
    const input = { thrust: i % 80 < 20, right: i % 100 < 40, tow: i % 61 === 0, fire: true };
    a = stepGame(a, input); b = stepGame(b, input);
  }
  assert.deepEqual(a, b); assert.deepEqual(initial, saved);
  for (const mode of ['waves', 'clear', 'survival', 'dream-rally']) {
    const ordinary = createGame({ mode });
    assert.equal('tow' in ordinary, false);
    assert.deepEqual(stepGame(ordinary, { tow: true }), stepGame(ordinary, {}));
  }
});
