import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, stepGame } from '../../src/game/core.js';

const settings = { seed: 808, mode: 'phase-shift', asteroidCount: 4, asteroidSpeed: 0.7 };
const rock = (id, x, y, layer, size = 1) => ({ id, x, y, layer, size, vx: 0, vy: 0, angle: 0, spin: 0 });
const shot = (id, x, y, layer) => ({ id, x, y, layer, vx: 0, vy: 0, ttl: 1 });
const empty = () => { const s = createGame(settings); s.asteroids = []; return s; };

test('phase mission starts balanced, is deterministic and leaves its input immutable', () => {
  const initial = createGame(settings), saved = structuredClone(initial);
  assert.deepEqual(initial.asteroids.map(r => r.layer), [0, 1, 0, 1]);
  let a = initial, b = createGame(settings);
  for (let i = 0; i < 600; i++) {
    const input = { phase: i % 61 < 10, fire: true, right: true, thrust: i % 50 < 20 };
    a = stepGame(a, input); b = stepGame(b, input);
  }
  assert.deepEqual(a, b);
  assert.deepEqual(initial, saved);
  assert.deepEqual(createGame(a.settings), initial);
});

test('inactive rocks ignore ship and wrong-layer shots; fragments inherit the target layer', () => {
  const s = empty();
  s.asteroids = [rock(100, s.ship.x, s.ship.y, 1, 3)];
  s.bullets = [shot(101, s.ship.x, s.ship.y, 0)];
  const ignored = stepGame(s);
  assert.equal(ignored.lives, 3);
  assert.equal(ignored.destroyed, 0);
  assert.equal(ignored.bullets.length, 1);
  s.ship.x = 50; s.bullets[0].layer = 1; s.nextId = 200;
  s.bullets.push(shot(102, 480, 320, 1));
  const hit = stepGame(s);
  assert.equal(hit.score, 20);
  assert.equal(hit.destroyed, 1);
  assert.deepEqual(hit.asteroids.map(r => [r.size, r.layer]), [[2, 1], [2, 1]]);
});

test('shots keep the firing layer after switching and can hit across the toroidal seam', () => {
  let s = empty();
  s.asteroids = [rock(100, 700, 100, 1)];
  s = stepGame(s, { fire: true });
  assert.equal(s.bullets[0].layer, 0);
  s = stepGame(s, { phase: true });
  assert.equal(s.phase.layer, 1);
  assert.equal(s.bullets[0].layer, 0);
  s.bullets = [shot(101, 2, 100, 0)];
  s.asteroids = [rock(102, 958, 100, 0)];
  assert.equal(stepGame(s).status, 'won');
});

test('E uses a press edge, enforces 0.8 seconds and works at the exact cooldown boundary', () => {
  let s = empty(); s.asteroids = [rock(100, 100, 100, 0)];
  s = stepGame(s, { phase: true }, 0.05);
  assert.equal(s.phase.layer, 1);
  for (let i = 0; i < 20; i++) s = stepGame(s, { phase: true }, 0.05);
  assert.equal(s.phase.layer, 1);
  assert.equal(s.phase.cooldown, 0);
  s = stepGame(s, {}, 0.05);
  s = stepGame(s, { phase: true }, 0.05);
  assert.equal(s.phase.layer, 0);
  for (let i = 0; i < 15; i++) s = stepGame(s, {}, 0.05);
  s = stepGame(s, { phase: true }, 0.05);
  assert.equal(s.phase.layer, 1);
  assert.equal(s.phase.cooldown, 0.8);
});

test('a shift can damage immediately; layer and cooldown survive respawn', () => {
  const s = empty();
  s.asteroids = [rock(100, s.ship.x, s.ship.y, 1)];
  const next = stepGame(s, { phase: true });
  assert.equal(next.lives, 2);
  assert.equal(next.phase.layer, 1);
  assert.equal(next.phase.cooldown, 0.8);
  assert.equal(next.ship.invulnerable, 2);
  assert.equal(stepGame(next, { phase: true }).lives, 2);
  s.lives = 1;
  assert.equal(stepGame(s, { phase: true }).status, 'gameover');
});

test('active ship collisions wrap; a remaining inactive target prevents premature victory', () => {
  const s = empty();
  s.ship.x = 2; s.ship.y = 100;
  s.asteroids = [rock(100, 958, 100, 0), rock(101, 400, 100, 1)];
  assert.equal(stepGame(s).lives, 2);
  s.asteroids.shift();
  assert.equal(stepGame(s).status, 'playing');
  s.bullets = [shot(102, 400, 100, 1)];
  const won = stepGame(s);
  assert.equal(won.status, 'won');
  assert.equal(won.wave, 1);
  assert.equal(stepGame(won, { phase: true }), won);
});

test('all 28 hits complete both layers in one run; ordinary missions have no layer fields', () => {
  let s = createGame(settings); s.ship.invulnerable = 100;
  for (let hit = 0; hit < 28; hit++) {
    const target = s.asteroids[0];
    s.bullets = [{ ...shot(s.nextId++, target.x, target.y, target.layer), vx: target.vx, vy: target.vy }];
    s = stepGame(s);
  }
  assert.equal(s.status, 'won');
  assert.equal(s.destroyed, 28);
  for (const mode of ['waves', 'clear', 'survival', 'dream-rally']) {
    const ordinary = stepGame(createGame({ mode }), { phase: true, fire: true });
    assert.equal('phase' in ordinary, false);
    assert.ok(ordinary.asteroids.every(r => !('layer' in r)));
    assert.ok(ordinary.bullets.every(b => !('layer' in b)));
  }
});
