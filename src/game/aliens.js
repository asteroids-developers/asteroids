import { WORLD, wrap, wrappedDelta, toroidalDistance } from './world.js';

export const ALIEN_HEIGHT = 24;

const LIGHTNING_SPEED = 260;
const LIGHTNING_LIFETIME = 2.25;
const LIGHTNING_RADIUS = 5;
const FIRE_INTERVAL = 3.5;
const DISABLE_SECONDS = 2;

export function updateAlienLightning(state, dt, shipRadius) {
  if (!state.settings.asteroidAliens) return;

  const { ship } = state;
  state.lightning = state.lightning.filter(bolt => {
    bolt.ttl -= dt;
    if (bolt.ttl <= 0) return false;
    bolt.x = wrap(bolt.x + bolt.vx * dt, WORLD.width);
    bolt.y = wrap(bolt.y + bolt.vy * dt, WORLD.height);
    if (toroidalDistance(ship, bolt) > shipRadius + LIGHTNING_RADIUS) return true;
    if (ship.invulnerable <= 0) ship.fireDisabledUntil = state.elapsed + DISABLE_SECONDS;
    return false;
  });

  for (const rock of state.asteroids) {
    if (!rock.alien) continue;
    rock.alien.cooldown -= dt;
    if (rock.alien.cooldown > 0) continue;
    const x = rock.x;
    const y = wrap(rock.y - ALIEN_HEIGHT, WORLD.height);
    const dx = wrappedDelta(ship.x - x, WORLD.width);
    const dy = wrappedDelta(ship.y - y, WORLD.height);
    const angle = Math.atan2(dy, dx);
    state.lightning.push({
      x, y, vx: Math.cos(angle) * LIGHTNING_SPEED, vy: Math.sin(angle) * LIGHTNING_SPEED,
      ttl: LIGHTNING_LIFETIME,
    });
    rock.alien.cooldown = FIRE_INTERVAL;
  }
}
