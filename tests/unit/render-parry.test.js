import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, stepGame, WORLD } from '../../src/game/core.js';
import { createRenderer } from '../../src/render.js';
import { PARRY } from '../../src/game/parry.js';

// Record circle positions in canvas coordinates without depending on a browser.
function recordingCanvas() {
  const circles = [], stack = [];
  let position = { x: 0, y: 0 };
  const ctx = new Proxy({
    save() { stack.push({ ...position }); },
    restore() { position = stack.pop(); },
    translate(x, y) { position.x += x; position.y += y; },
    arc(x, y, radius) { circles.push({ x: position.x + x, y: position.y + y, radius }); },
  }, { get(target, key) { return key in target ? target[key] : () => {}; } });
  return { canvas: { getContext: () => ctx }, circles };
}

test('parry ring only appears on the side where enemy shots can be intercepted', () => {
  const oldWindow = globalThis.window;
  globalThis.window = { devicePixelRatio: 1 };
  try {
    for (const x of [2, WORLD.width - 2]) {
      const state = createGame({ mode: 'parry-duel', ufoEnabled: true });
      state.asteroids = []; state.ufoCountdown = 10;
      state.ship.x = x;
      const opposite = WORLD.width - x;
      state.enemyBullets = [
        { id: 101, x, y: state.ship.y, vx: 0, vy: 0, ttl: 2 },
        { id: 102, x: opposite, y: state.ship.y, vx: x < 480 ? -210 : 210, vy: 0, ttl: 2 },
      ];
      const next = stepGame(state, { fire: true });
      assert.equal(next.parry.reflected.length, 1);
      assert.deepEqual(next.enemyBullets.map(shot => shot.id), [102]);
      const { canvas, circles } = recordingCanvas();
      createRenderer(canvas)(next);
      assert.deepEqual(circles.filter(circle => circle.radius === PARRY.radius), [
        { x, y: state.ship.y, radius: PARRY.radius },
      ]);
    }
  } finally {
    if (oldWindow === undefined) delete globalThis.window;
    else globalThis.window = oldWindow;
  }
});
