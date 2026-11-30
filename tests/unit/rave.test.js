import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, stepGame, WORLD } from '../../src/game/core.js';
import { RAVE, prepareRave } from '../../src/game/rave.js';

const preset = JSON.parse(readFileSync(new URL('../../src/missions/presets/orbit-rave.json', import.meta.url)));
const game = () => createGame(preset);
const rock = (id, x, y) => ({ id, x, y, vx: 0, vy: 0, size: 1, angle: 0, spin: 0 });

test('a separate press in the beat window grants a triple shot, protection and score', () => {
  const initial = game();
  const next = stepGame(initial, { fire: true }, 1 / 60);
  assert.equal(next.rave.sync, 1);
  assert.equal(next.rave.combo, 1);
  assert.equal(next.bullets.length, 3);
  assert.equal(next.score, 25);
  assert.ok(next.ship.invulnerable > 0);
  assert.equal(initial.rave.sync, 0);
  assert.equal(initial.bullets.length, 0);
});

test('early and late beat boundaries are accepted; an offbeat press resets combo and spends two charges', () => {
  for (const time of [0.5 - RAVE.windowSeconds, 0.5 + RAVE.windowSeconds]) {
    const state = game();
    state.elapsed = time - 0.01;
    const next = stepGame(state, { fire: true }, 0.01);
    assert.equal(next.rave.sync, 1, 'boundary at ' + time);
  }
  const state = game();
  state.elapsed = 0.24;
  state.rave.sync = 3;
  state.rave.combo = 3;
  const next = stepGame(state, { fire: true }, 0.01);
  assert.equal(next.rave.sync, 1);
  assert.equal(next.rave.combo, 0);
  assert.equal(next.rave.feedback, 'Мимо бита: −2');
  assert.equal(next.bullets.length, 1);
});

test('holding or spamming Space cannot score twice in one beat', () => {
  let state = stepGame(game(), { fire: true }, 1 / 60);
  const score = state.score;
  for (let frame = 0; frame < 10; frame++) state = stepGame(state, { fire: true }, 1 / 60);
  assert.equal(state.rave.sync, 1);
  assert.equal(state.score, score);
  assert.equal(state.bullets.length, 3);
  let repeated = stepGame(game(), { fire: true }, 0.01);
  repeated = stepGame(repeated, {}, 0.01);
  repeated = stepGame(repeated, { fire: true }, 0.01);
  assert.equal(repeated.rave.sync, 1);
});

test('a queued short press fires even when the physical key is already released', () => {
  const state = game();
  state.elapsed = 0.48;
  const next = stepGame(state, { fire: false, firePressed: true }, 1 / 60);
  assert.equal(next.rave.sync, 1);
  assert.equal(next.bullets.length, 3);
  assert.equal(next.rave.fireHeld, false);
  const idle = stepGame(next, { fire: false }, 1 / 60);
  assert.equal(idle.rave.sync, 1);
  assert.equal(idle.bullets.length, 3);
});

test('pointer aiming applies before an on-beat impulse and a queued triple shot', () => {
  const state = game();
  const next = stepGame(state, { firePressed: true, thrust: true,
    pointer: { x: state.ship.x + 100, y: state.ship.y } }, 1 / 60);
  assert.equal(next.ship.angle, 0);
  assert.ok(next.ship.vx > 100);
  assert.equal(next.rave.sync, 1);
  assert.equal(next.bullets.length, 3);
  assert.ok(next.bullets.every(shot => shot.vx > 0));
});

test('the reported eight-frame spam without movement cannot charge or win the mission', () => {
  let state = game(), maxCharge = 0;
  for (let frame = 0; frame <= 2880 && state.status === 'playing'; frame++) {
    state = stepGame(state, { fire: frame % 8 === 0 }, 1 / 60);
    maxCharge = Math.max(maxCharge, state.rave.sync);
  }
  assert.equal(maxCharge, 1);
  assert.equal(state.status, 'gameover');
});

test('offbeat tapping rates cannot accumulate victory charge even without any hazards', () => {
  // Isolate the scoring clock so a collision cannot hide an alternative spam exploit.
  // 30 and 60 frames match real beats and are intentionally valid.
  for (let period = 2; period <= 75; period++) {
    const state = game();
    let maxCharge = 0;
    for (let frame = 0; frame < 2880; frame++) {
      state.elapsed = (frame + 1) / 60;
      prepareRave(state, { fire: frame % period === 0 }, 1 / 60);
      maxCharge = Math.max(maxCharge, state.rave.sync);
    }
    if (period === 30 || period === 60) assert.ok(maxCharge >= RAVE.syncRequired);
    else assert.ok(maxCharge < RAVE.syncRequired, 'spam every ' + period + ' frames reached ' + maxCharge);
    assert.ok(state.rave.sync >= 0);
  }
});

test('human-sized timing variation inside the beat window still earns full charge', () => {
  const state = game();
  const offsets = [0, -4, 3, -2, 2, 4, -1];
  const presses = new Set(Array.from({ length: 96 }, (_, beat) => Math.max(0, beat * 30 + offsets[beat % offsets.length])));
  for (let frame = 0; frame < 2880; frame++) {
    state.elapsed = (frame + 1) / 60;
    prepareRave(state, { fire: presses.has(frame) }, 1 / 60);
  }
  assert.equal(state.rave.sync, 96);
  assert.equal(state.rave.bestCombo, 96);
});

test('thrust in the beat gives a movement boost, while thrust never earns shot charge', () => {
  const beat = game();
  const offbeat = game();
  offbeat.elapsed = 0.24;
  const a = stepGame(beat, { thrust: true }, 0.01);
  const b = stepGame(offbeat, { thrust: true }, 0.01);
  assert.ok(Math.hypot(a.ship.vx, a.ship.vy) > Math.hypot(b.ship.vx, b.ship.vy) + 100);
  assert.equal(a.rave.sync, 0);
});

test('eight accurate shots bank one shield, capped at two; a hit consumes it once', () => {
  let state = game();
  state.asteroids = [];
  state.spawnCountdown = 100;
  for (let beat = 0; beat < 24; beat++) {
    state.elapsed = beat * 0.5;
    state = stepGame(state, { fire: true }, 0.01);
    state = stepGame(state, {}, 0.01);
  }
  assert.equal(state.rave.shields, 2);
  state.ship.invulnerable = 0;
  state.rave.pulse = 0;
  state.asteroids = [rock(900, state.ship.x, state.ship.y)];
  const protectedState = stepGame(state, {}, 0.01);
  assert.equal(protectedState.rave.shields, 1);
  assert.equal(protectedState.lives, 3);
  assert.equal(stepGame(protectedState, {}, 0.01).rave.shields, 1);
});

test('bass rings warn for two beats, then sweep through the ship once', () => {
  let state = game();
  state.elapsed = 2.99;
  state.rave.beat = 5;
  state.asteroids = [];
  state.spawnCountdown = 100;
  state = stepGame(state, {}, 0.01);
  assert.equal(state.rave.rings.length, 1);
  const ring = state.rave.rings[0];
  state.ship.x = ring.x + 80;
  state.ship.y = ring.y;
  for (let i = 0; i < 15; i++) state = stepGame(state, {}, 0.05);
  assert.equal(state.lives, 3);
  assert.equal(state.rave.rings[0].radius, 0);
  for (let i = 0; i < 20; i++) state = stepGame(state, {}, 0.05);
  assert.equal(state.lives, 2);
  assert.equal(state.rave.rings[0].hit, true);
  const life = state.lives;
  state.ship.invulnerable = 0;
  state = stepGame(state, {}, 0.05);
  assert.equal(state.lives, life);
});

test('a last-life collision beats the final drop; survival without enough sync loses', () => {
  for (const sync of [0, RAVE.syncRequired]) {
    const state = game();
    state.elapsed = 47.99;
    state.rave.sync = sync;
    state.rave.beat = 95;
    state.asteroids = [];
    const end = stepGame(state, {}, 0.05);
    assert.equal(end.elapsed, 48);
    assert.equal(end.status, sync ? 'won' : 'gameover');
    assert.strictEqual(stepGame(end, { fire: true }, 0.05), end);
  }
  const state = game();
  state.elapsed = 47.99;
  state.rave.sync = 20;
  state.lives = 1;
  state.asteroids = [rock(900, state.ship.x, state.ship.y)];
  assert.equal(stepGame(state, {}, 0.05).status, 'gameover');
});

test('bass-ring collision matches its visible half-width and catches a crossing step', () => {
  for (const [distance, expectedLives] of [[125, 3], [123.2, 2], [95, 2]]) {
    const state = game();
    state.asteroids = [];
    state.spawnCountdown = 100;
    state.elapsed = 4 + 100 / RAVE.ringSpeed;
    state.rave.beat = Math.floor(state.elapsed / RAVE.beatSeconds);
    state.rave.rings = [{ id: 500, x: 240, y: 220, born: 3, radius: 100, hit: false }];
    state.ship.x = 240 + distance;
    state.ship.y = 220;
    const next = stepGame(state, {}, 0.01);
    assert.equal(next.lives, expectedLives, 'ship radius at distance ' + distance);
  }
});

test('rave rocks and hits do not wrap through the far edge; legacy games have no rave state', () => {
  const state = game();
  state.ship.x = 1;
  state.asteroids = [rock(900, WORLD.width - 1, state.ship.y)];
  assert.equal(stepGame(state, {}, 0.01).lives, 3);
  assert.equal(createGame().rave, undefined);
  assert.throws(() => createGame({ mode: 'orbit-rave', durationSeconds: 15 }), /at least 16/);
});

test('the complete preset is winnable with ordinary controls and replays deterministically', () => {
  const play = () => {
    let state = game();
    for (let frame = 0; frame <= 2880 && state.status === 'playing'; frame++) {
      state = stepGame(state, { fire: frame % 30 < 3, thrust: frame % 30 < 15, right: true }, 1 / 60);
      assert.ok(state.rave.rings.length <= 2);
      assert.ok(state.rave.shields <= 2);
    }
    return state;
  };
  const won = play();
  assert.equal(won.status, 'won');
  assert.equal(won.elapsed, 48);
  assert.equal(won.lives, 3);
  assert.ok(won.rave.sync >= RAVE.syncRequired);
  assert.deepEqual(play(), won);
  assert.deepEqual(createGame(won.settings), game());
});
