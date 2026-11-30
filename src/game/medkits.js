import { GRAVITY } from './gravity.js';
import { random } from './spawn.js';
import { TOW } from './tow.js';
import { WORLD, RADII, SHIP_RADIUS, toroidalDistance } from './world.js';

export const MAX_HEALTH = 3;
export const MEDKIT_RADIUS = 14;
const MAX_MEDKITS = 3;
const RESPAWN_SECONDS = 12;
const FIELD_MARGIN = 48;

function spawnMedkit(state, medkits) {
  for (let attempt = 0; attempt < 48; attempt++) {
    const position = {
      x: FIELD_MARGIN + random(medkits) * (WORLD.width - 2 * FIELD_MARGIN),
      y: FIELD_MARGIN + random(medkits) * (WORLD.height - 2 * FIELD_MARGIN),
    };
    if (toroidalDistance(position, state.ship) < 100) continue;
    if (medkits.items.some(item => toroidalDistance(position, item) < 100)) continue;
    if (state.asteroids.some(rock =>
      toroidalDistance(position, rock) < MEDKIT_RADIUS + RADII[rock.size] + 12)) continue;
    if (state.rally?.pickups.some(heart => toroidalDistance(position, heart) < 40)) continue;
    if (state.gravity && toroidalDistance(position, GRAVITY) < GRAVITY.radius + SHIP_RADIUS + MEDKIT_RADIUS) continue;
    if (state.tow?.cargo.some(cargo => toroidalDistance(position, cargo) < TOW.cargoRadius + MEDKIT_RADIUS)) continue;
    medkits.items.push(position);
    return;
  }
}

export function createMedkits(state) {
  // Use a separate random stream so replenishment doesn't alter mission spawning.
  const medkits = { rng: state.rng, items: [], spawnCountdown: RESPAWN_SECONDS };
  for (let i = 0; i < MAX_MEDKITS; i++) spawnMedkit(state, medkits);
  return medkits;
}

export function updateMedkits(state, dt) {
  const { medkits, ship } = state;
  medkits.items = medkits.items.filter(item => {
    if (toroidalDistance(ship, item) > SHIP_RADIUS + MEDKIT_RADIUS) return true;
    ship.health = Math.min(MAX_HEALTH, ship.health + 1);
    return false;
  });
  if (medkits.items.length === MAX_MEDKITS) {
    medkits.spawnCountdown = RESPAWN_SECONDS;
    return;
  }
  medkits.spawnCountdown -= dt;
  if (medkits.spawnCountdown <= 0) {
    spawnMedkit(state, medkits);
    medkits.spawnCountdown += RESPAWN_SECONDS;
  }
}
