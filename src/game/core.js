// Simulation uses seconds and logical pixels; browser rendering is a separate adapter.
import { WORLD, RADII, wrap, toroidalDistance } from './world.js';
import { makeAsteroid, spawnWave, spawnIncoming } from './spawn.js';
import { createRally, prepareRally, advanceRally, rallySpawnInterval, RALLY } from './rally.js';
import { advanceEscape, createEscapeGame, ESCAPE_MODE, ESCAPE_SECONDS } from './asteroid-escape.js';
export { WORLD, RADII, toroidalDistance } from './world.js';
import { TOW, createTow, prepareTow, advanceTow } from './tow.js';
import { updateUfo, resolveUfoHits } from './ufo.js';
import { GRAVITY, applyGravity, crossesGravityCore } from './gravity.js';
import { ENDLESS_MODE, MAX_HP, createEndless, prepareEndless, advanceEndless, emitEffect } from './endless.js';
const POINTS = { 1: 100, 2: 50, 3: 20 };
const SHIP_RADIUS = 12;
const TURN_RATE = 3.6;
// A cursor on the ship itself has no direction; below this distance keys take over.
const AIM_DEADZONE = 4;

export function validateSettings({
  seed, asteroidCount, asteroidSpeed, mode = 'waves',
  durationSeconds = 60, spawnIntervalSeconds = 1.25, ufoEnabled = false, gravityEnabled = false,
}) {
  if (typeof gravityEnabled !== 'boolean' || (gravityEnabled && (mode !== 'survival' || ufoEnabled))) {
    throw new TypeError('Gravity requires survival mode without UFOs and a boolean flag');
  }
  if (typeof ufoEnabled !== 'boolean' || (ufoEnabled && mode !== 'survival')) throw new TypeError('UFO requires survival mode and a boolean flag');
  if (!['waves', 'clear', 'survival', 'dream-rally', 'space-tow', ENDLESS_MODE, ESCAPE_MODE].includes(mode)) throw new TypeError('unknown mission mode');
  if (!Number.isFinite(durationSeconds) || durationSeconds < 1 || durationSeconds > 600) {
    throw new RangeError('durationSeconds must be between 1 and 600');
  }
  if (!Number.isFinite(spawnIntervalSeconds) || spawnIntervalSeconds < 0.25 || spawnIntervalSeconds > 10) {
    throw new RangeError('spawnIntervalSeconds must be between 0.25 and 10');
  }
  if (mode === 'dream-rally' && durationSeconds < 45) throw new RangeError('dream-rally needs at least 45 seconds');
  if (!Number.isSafeInteger(seed)) throw new TypeError('seed must be a safe integer');
  if (!Number.isInteger(asteroidCount) || asteroidCount < 1 || asteroidCount > 30) {
    throw new RangeError('asteroidCount must be between 1 and 30');
  }
  if (!Number.isFinite(asteroidSpeed) || asteroidSpeed <= 0) {
    throw new RangeError('asteroidSpeed must be finite and positive');
  }
}

export function createGame({
  seed = 1, asteroidCount = 5, asteroidSpeed = 1, mode = 'waves',
  durationSeconds = mode === ESCAPE_MODE ? ESCAPE_SECONDS : 60, spawnIntervalSeconds = 1.25, ufoEnabled = false, gravityEnabled = false,
} = {}) {
  const settings = { seed, asteroidCount, asteroidSpeed, mode, durationSeconds, spawnIntervalSeconds, ufoEnabled, gravityEnabled };
  validateSettings(settings);
  if (mode === ESCAPE_MODE) return createEscapeGame(settings);
  const state = {
    status: 'playing', score: 0, lives: 3, wave: 1, elapsed: 0, destroyed: 0,
    spawnCountdown: spawnIntervalSeconds,
    settings, rng: seed >>> 0, nextId: 1, ship: newShip(mode),
    asteroids: [], bullets: [], ufo: null, enemyBullets: [], ufoCountdown: 2, ufosDestroyed: 0,
  };
  spawnWave(state);
  if (mode === 'space-tow') state.tow = createTow(state);
  if (gravityEnabled) state.gravity = { absorbed: 0 };
  if (mode === 'dream-rally') state.rally = createRally(state);
  if (mode === ENDLESS_MODE) { state.endless = createEndless(); state.ship.health = MAX_HP; }
  return state;
}

function newShip(mode) {
  return {
    x: mode === 'space-tow' ? TOW.dock.x : WORLD.width / 2,
    y: mode === 'space-tow' ? TOW.dock.y : WORLD.height / 2, vx: 0, vy: 0,
    angle: -Math.PI / 2, cooldown: 0, invulnerable: 0,
  };
}

function distanceToRock(state, body, rock) {
  return ['survival', 'dream-rally'].includes(state.settings.mode)
    ? Math.hypot(body.x - rock.x, body.y - rock.y)
    : toroidalDistance(body, rock);
}

function move(body, dt, gravityEnabled = false, radius = 0) {
  const next = { x: body.x + body.vx * dt, y: body.y + body.vy * dt };
  const coreHit = gravityEnabled && crossesGravityCore(body, next, radius);
  body.x = wrap(next.x, WORLD.width);
  body.y = wrap(next.y, WORLD.height);
  return coreHit;
}

/** Pointer aiming sets the heading at once, so the ship looks exactly at the cursor. */
function aimAtPointer(ship, pointer) {
  if (!pointer || !Number.isFinite(pointer.x) || !Number.isFinite(pointer.y)) return false;
  const dx = pointer.x - ship.x;
  const dy = pointer.y - ship.y;
  if (Math.hypot(dx, dy) < AIM_DEADZONE) return false;
  ship.angle = Math.atan2(dy, dx);
  return true;
}

function steer(state, input, dt, aimed) {
  const ship = state.ship;
  ship.invulnerable = Math.max(0, ship.invulnerable - dt);
  ship.cooldown = Math.max(0, ship.cooldown - dt);
  if (!aimed) {
    ship.angle += (Number(Boolean(input.right)) - Number(Boolean(input.left))) * TURN_RATE * dt;
  }
  const towing = state.tow?.tetherId != null;
  const acceleration = towing ? 230 * 0.75 : 230;
  if (input.thrust) {
    ship.vx += Math.cos(ship.angle) * acceleration * dt;
    ship.vy += Math.sin(ship.angle) * acceleration * dt;
  }
  const speed = Math.hypot(ship.vx, ship.vy);
  const limit = state.rally?.dashRemaining > 0 ? RALLY.dashSpeed : towing ? TOW.maxSpeed : state.gravity ? GRAVITY.shipSpeedLimit : 340;
  const scale = speed > limit ? limit / speed : 1;
  ship.vx *= scale * Math.exp(-0.12 * dt);
  ship.vy *= scale * Math.exp(-0.12 * dt);
  if (state.gravity) applyGravity(ship, state.elapsed, dt);
  const coreHit = move(ship, dt, Boolean(state.gravity), SHIP_RADIUS);
  if (input.fire && ship.cooldown <= 0 && !coreHit) {
    const powered = state.rally?.powerRemaining > 0;
    ship.cooldown = powered ? 0.13 : 0.18;
    for (const spread of powered ? [-0.18, 0, 0.18] : [0]) {
      const angle = ship.angle + spread;
      const shot = {
        id: state.nextId++,
        x: wrap(ship.x + Math.cos(angle) * 19, WORLD.width),
        y: wrap(ship.y + Math.sin(angle) * 19, WORLD.height),
        vx: Math.cos(angle) * 550 + ship.vx,
        vy: Math.sin(angle) * 550 + ship.vy,
        ttl: 1.25,
      };
      if (state.endless) {
        const rank = state.endless.skills.plasma;
        shot.radius = 2.5 + rank * 3;
        shot.damage = 1 + rank;
        if (rank) emitEffect(state, 'muzzle', shot.x, shot.y, '#ffc57a', 0.2);
      }
      state.bullets.push(shot);
    }
  }
  return coreHit;
}

// The seam follows the local x axis of the rotating rock.
function hitsSeam(rock, shot, wraps) {
  let dx = shot.x - rock.x;
  let dy = shot.y - rock.y;
  if (wraps) {
    dx -= WORLD.width * Math.round(dx / WORLD.width);
    dy -= WORLD.height * Math.round(dy / WORLD.height);
  }
  return Math.abs(dy * Math.cos(rock.angle) - dx * Math.sin(rock.angle)) <= 6;
}

function resolveHits(state, wraps, coreHit) {
  const destroyed = new Set();
  const spent = new Set();
  const fragments = [];
  for (const shot of state.bullets) {
    for (const rock of state.asteroids) {
      if (destroyed.has(rock.id)) continue;
      if (distanceToRock(state, shot, rock) > RADII[rock.size] + (shot.radius || 2)) continue;
      destroyed.add(rock.id);
      spent.add(shot.id);
      state.score += POINTS[rock.size];
      state.destroyed++;
      if (rock.size > 1) {
        const alongSeam = rock.size === 3 && hitsSeam(rock, shot, wraps);
        for (const sign of [-1, 1]) {
          const piece = makeAsteroid(state, rock.x, rock.y, rock.size - 1);
          if (alongSeam) {
            const speed = Math.hypot(piece.vx, piece.vy);
            piece.vx = sign * Math.cos(rock.angle) * speed;
            piece.vy = sign * Math.sin(rock.angle) * speed;
          }
          fragments.push(piece);
        }
      }
      break;
    }
  }
  state.bullets = state.bullets.filter(shot => !spent.has(shot.id));
  state.asteroids = state.asteroids.filter(rock => !destroyed.has(rock.id)).concat(fragments);
  const enemyHit = resolveUfoHits(state);
  if (state.ship.invulnerable > 0) return;
  const hit = state.asteroids.some(rock =>
    distanceToRock(state, state.ship, rock) < SHIP_RADIUS + RADII[rock.size]);
  if (!hit && !enemyHit && !coreHit) return;
  damageShip(state);
}

function damageShip(state) {
  if (state.status !== 'playing' || state.ship.invulnerable > 0) return;
  if (state.endless) {
    if (state.endless.shieldTime > 0) return;
    state.ship.health--;
    emitEffect(state, 'hit', state.ship.x, state.ship.y, '#ff708c');
    if (state.ship.health > 0) { state.ship.invulnerable = 1.2; return; }
  }
  if (state.rally?.shields > 0) {
    state.rally.shields--;
    state.ship.invulnerable = 1;
    return;
  }
  if (state.tow) { state.tow.tetherId = null; state.tow.message = 'Трос отпущен после удара'; }
  state.lives--;
  if (state.lives === 0) {
    state.status = 'gameover';
  } else {
    state.ship = { ...newShip(state.settings.mode), invulnerable: 2 };
    if (state.endless) state.ship.health = MAX_HP;
    if (state.rally) { state.rally.dashRemaining = 0; state.rally.powerRemaining = 0; }
  }
}

/** Return a new state. dt is in seconds; callers should use a fixed 1/60 step. */
export function stepGame(previous, input = {}, dt = 1 / 60) {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError('time step must be finite and non-negative');
  if (previous.status !== 'playing' || dt === 0) return previous;
  if (previous.endless?.phase === 'upgrade') return previous;
  const state = structuredClone(previous);
  dt = Math.min(dt, 0.05);
  if (state.settings.mode === ESCAPE_MODE) {
    advanceEscape(state, input, dt);
    return state;
  }
  const survival = ['survival', 'dream-rally'].includes(state.settings.mode);
  const timed = survival || Boolean(state.tow);
  if (timed) dt = Math.min(dt, Math.max(0, state.settings.durationSeconds - state.elapsed));
  state.elapsed = timed ? Math.min(state.settings.durationSeconds, state.elapsed + dt) : state.elapsed + dt;
  if (state.endless) prepareEndless(state, input, dt);
  if (state.tow) prepareTow(state, input);
  // Aim before the rally dash so a turn and Shift in one step share a heading.
  const aimed = aimAtPointer(state.ship, input.pointer);
  if (state.rally) prepareRally(state, input, dt);
  const coreHit = steer(state, input, dt, aimed);
  const absorbed = new Set();
  for (const rock of state.asteroids) {
    if (survival) {
      if (state.gravity) {
        applyGravity(rock, state.elapsed, dt);
        if (crossesGravityCore(rock, { x: rock.x + rock.vx * dt, y: rock.y + rock.vy * dt }, RADII[rock.size])) {
          absorbed.add(rock.id);
        }
      }
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      const radius = RADII[rock.size];
      if (rock.y < radius || rock.y > WORLD.height - radius) {
        rock.y = Math.max(radius, Math.min(WORLD.height - radius, rock.y));
        rock.vy *= -1;
      }
    } else {
      move(rock, dt);
    }
    rock.angle += rock.spin * dt;
  }
  if (state.gravity) state.gravity.absorbed += absorbed.size;
  if (survival) state.asteroids = state.asteroids.filter(rock =>
    !absorbed.has(rock.id) && rock.x >= -RADII[rock.size] && (rock.vx <= 0 || rock.x <= WORLD.width + RADII[rock.size]));
  for (const shot of state.bullets) {
    if (state.gravity) applyGravity(shot, state.elapsed, dt);
    if (move(shot, dt, Boolean(state.gravity), 2)) shot.ttl = 0;
    shot.ttl -= dt;
  }
  state.bullets = state.bullets.filter(shot => shot.ttl > 0);
  updateUfo(state, dt);
  resolveHits(state, !survival, coreHit);
  // Collision loss takes precedence over completing an objective in the same step.
  if (state.status !== 'playing') return state;
  if (state.endless) { advanceEndless(state, dt, damageShip, previous.ship); return state; }
  if (state.tow) { advanceTow(state, dt); return state; }
  if (state.rally) {
    advanceRally(state, dt, damageShip);
    if (state.status !== 'playing') return state;
    state.spawnCountdown -= dt;
    if (state.spawnCountdown <= 0) {
      spawnIncoming(state);
      state.spawnCountdown += rallySpawnInterval(state);
    }
    return state;
  }
  if (survival) {
    if (state.elapsed >= state.settings.durationSeconds) {
      state.status = 'won';
    } else {
      state.spawnCountdown -= dt;
      if (state.spawnCountdown <= 0) {
        spawnIncoming(state);
        state.spawnCountdown += state.settings.spawnIntervalSeconds;
      }
    }
  } else if (state.asteroids.length === 0) {
    if (state.settings.mode === 'clear') state.status = 'won';
    else { state.wave++; spawnWave(state); }
  }
  return state;
}
