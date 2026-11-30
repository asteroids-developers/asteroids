import { WORLD, RADII } from './world.js';

export const DOOMSDAY = Object.freeze({
  dropSeconds: 3,
  blastSeconds: 3,
  waveSeconds: 1.6,
  center: Object.freeze({ x: WORLD.width / 2, y: WORLD.height / 2 }),
  // Includes incoming objects and their complete collision circles at every edge.
  blastRadius: Math.hypot(WORLD.width / 2, WORLD.height / 2) + RADII[3] * 3,
});

export function createDoomsday() {
  return { phase: 'countdown', blastElapsed: 0, eliminated: 0 };
}

export function beginBlast(state) {
  state.doomsday.phase = 'blast';
  state.bullets = [];
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.invulnerable = DOOMSDAY.blastSeconds;
}

// The finale advances only with simulation time, so pause and replay remain deterministic.
export function advanceBlast(state, dt) {
  const finale = state.doomsday;
  const elapsed = Math.min(DOOMSDAY.blastSeconds, finale.blastElapsed + dt);
  state.elapsed += elapsed - finale.blastElapsed;
  finale.blastElapsed = elapsed;
  const radius = DOOMSDAY.blastRadius * Math.min(1, elapsed / DOOMSDAY.waveSeconds);
  state.asteroids = state.asteroids.filter(rock => {
    if (Math.hypot(rock.x - DOOMSDAY.center.x, rock.y - DOOMSDAY.center.y) > radius + RADII[rock.size]) return true;
    finale.eliminated++;
    state.destroyed++;
    state.score += { 1: 100, 2: 50, 3: 20 }[rock.size];
    return false; // The shockwave vaporizes fragments instead of splitting them.
  });
  if (elapsed >= DOOMSDAY.blastSeconds) {
    finale.phase = 'complete';
    state.status = 'won';
  }
}
