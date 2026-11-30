import { WORLD, RADII, toroidalDistance, wrap } from './world.js';

export const ESCAPE_MODE = 'asteroid-escape';
export const ESCAPE_SECONDS = 30;
export const ROCK_RADIUS = RADII[2];
export const SHOT_RADIUS = 4;

const ROCK_SPEED = 260;
const PATROL_SPEED = 90;
const SHOT_SPEED = 230;
const SHOT_LIFETIME = 2.5;
const SHOT_INTERVAL = 1.5;
// Repeated 1/60 steps can fall a few ulps short of the target second.
const TIME_EPSILON = 1e-9;

function aim(hunter, rock) {
  const dx = wrap(rock.x - hunter.x + WORLD.width / 2, WORLD.width) - WORLD.width / 2;
  const dy = wrap(rock.y - hunter.y + WORLD.height / 2, WORLD.height) - WORLD.height / 2;
  return Math.atan2(dy, dx);
}

export function createEscapeGame(settings) {
  const rock = { x: WORLD.width / 2, y: WORLD.height * 5 / 8, angle: 0 };
  const hunter = { x: WORLD.width / 4, y: WORLD.height * 3 / 16, angle: 0 };
  hunter.angle = aim(hunter, rock);
  return { settings, elapsed: 0, status: 'playing', rock, hunter, shots: [], nextShotAt: 2 };
}

function fire(hunter) {
  const dx = Math.cos(hunter.angle);
  const dy = Math.sin(hunter.angle);
  return {
    x: wrap(hunter.x + 18 * dx, WORLD.width),
    y: wrap(hunter.y + 18 * dy, WORLD.height),
    vx: dx * SHOT_SPEED, vy: dy * SHOT_SPEED, ttl: SHOT_LIFETIME,
  };
}

export function advanceEscape(state, input, dt) {
  dt = Math.min(dt, state.settings.durationSeconds - state.elapsed);
  state.elapsed += dt;
  const { rock, hunter } = state;
  const dx = Number(Boolean(input.right)) - Number(Boolean(input.left));
  const dy = Number(Boolean(input.down)) - Number(Boolean(input.up));
  const travel = ROCK_SPEED * dt / (Math.hypot(dx, dy) || 1);
  rock.x = wrap(rock.x + dx * travel, WORLD.width);
  rock.y = wrap(rock.y + dy * travel, WORLD.height);
  rock.angle += 0.7 * dt;
  hunter.x = wrap(hunter.x + PATROL_SPEED * dt, WORLD.width);
  hunter.angle = aim(hunter, rock);

  for (const shot of state.shots) {
    shot.x = wrap(shot.x + shot.vx * dt, WORLD.width);
    shot.y = wrap(shot.y + shot.vy * dt, WORLD.height);
    shot.ttl -= dt;
  }
  state.shots = state.shots.filter(shot => shot.ttl > TIME_EPSILON);
  if (state.elapsed + TIME_EPSILON >= state.nextShotAt) {
    state.shots.push(fire(hunter));
    state.nextShotAt += SHOT_INTERVAL;
  }
  if (state.shots.some(shot => toroidalDistance(rock, shot) <= ROCK_RADIUS + SHOT_RADIUS)) {
    state.status = 'gameover';
  } else if (state.elapsed + TIME_EPSILON >= state.settings.durationSeconds) {
    state.elapsed = state.settings.durationSeconds;
    state.status = 'won';
  }
}
