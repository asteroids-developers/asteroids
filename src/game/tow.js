import { WORLD, RADII, wrap, toroidalDistance } from './world.js';
import { random } from './spawn.js';

export const TOW = Object.freeze({
  dock: Object.freeze({ x: 160, y: 320, radius: 70 }),
  cargoRadius: 16, captureRadius: 110, slack: 90, breakDistance: 190,
  maxAcceleration: 300, maxSpeed: 240, deliveryRadius: 50, deliverySpeed: 80,
});

// Shared by the spring, capture rules and renderer, including both corner seams.
export function towDelta(from, to) {
  return {
    x: wrap(to.x - from.x + WORLD.width / 2, WORLD.width) - WORLD.width / 2,
    y: wrap(to.y - from.y + WORLD.height / 2, WORLD.height) - WORLD.height / 2,
  };
}

export function createTow(state) {
  const cargo = [[720, 160], [780, 320], [720, 480]].map(([x, y], index) => ({
    id: state.nextId++, label: index + 1, x, y, vx: 0, vy: 0, hp: 3, invulnerable: 0,
  }));
  // Retain ordinary asteroid generation, relocating only unsafe placements.
  // Both the random search and deterministic grid fallback are bounded.
  const placed = [];
  for (const rock of state.asteroids) {
    const safe = p => toroidalDistance(p, TOW.dock) >= 180
      && cargo.every(c => toroidalDistance(p, c) >= RADII[rock.size] + TOW.cargoRadius + 24)
      && placed.every(r => toroidalDistance(p, r) >= RADII[rock.size] + RADII[r.size] + 12);
    if (!safe(rock)) {
      let position;
      for (let attempt = 0; attempt < 64 && !position; attempt++) {
        const candidate = { x: random(state) * WORLD.width, y: random(state) * WORLD.height };
        if (safe(candidate)) position = candidate;
      }
      for (let cell = 0; cell < 240 && !position; cell++) {
        const candidate = { x: (cell % 20 + 0.5) * WORLD.width / 20,
          y: (Math.floor(cell / 20) + 0.5) * WORLD.height / 12 };
        if (safe(candidate)) position = candidate;
      }
      if (!position) {
        // Repack the complete wave on a staggered, toroidally separated grid.
        // Greedy relocation may otherwise strand the last body in dense presets.
        const grid = [];
        for (let row = 0; row < 7; row++) {
          for (let column = 0; column < 9; column++) {
            const p = { x: 30 + column * 100 + (row % 2) * 50, y: 44 + row * 88 };
            if (toroidalDistance(p, TOW.dock) >= 180
              && cargo.every(c => toroidalDistance(p, c) >= RADII[3] + TOW.cargoRadius + 24)) grid.push(p);
          }
        }
        if (grid.length < state.asteroids.length) throw new Error('No safe cargo mission spawn positions');
        state.asteroids.forEach((body, index) => Object.assign(body, grid[index]));
        break;
      }
      Object.assign(rock, position);
    }
    placed.push(rock);
  }
  return { cargo, deliveredIds: [], tetherId: null, pressed: false, reason: null,
    message: 'Подлетите к капсуле и нажмите E' };
}

export function prepareTow(state, input) {
  const tow = state.tow;
  if (input.tow && !tow.pressed) {
    if (tow.tetherId !== null) {
      tow.tetherId = null;
      tow.message = 'Трос отпущен';
    } else {
      const candidates = tow.cargo.map(c => ({ c, distance: toroidalDistance(c, state.ship) }))
        .filter(item => item.distance <= TOW.captureRadius)
        .sort((a, b) => a.distance - b.distance || a.c.id - b.c.id);
      if (candidates.length) {
        tow.tetherId = candidates[0].c.id;
        tow.message = 'Груз на тросе · заходите в док медленно';
      } else tow.message = 'Слишком далеко · подлетите ближе';
    }
  }
  tow.pressed = Boolean(input.tow);
}

function limitVelocity(cargo) {
  const speed = Math.hypot(cargo.vx, cargo.vy);
  if (speed > TOW.maxSpeed) {
    cargo.vx *= TOW.maxSpeed / speed;
    cargo.vy *= TOW.maxSpeed / speed;
  }
}

export function advanceTow(state, dt) {
  const tow = state.tow;
  for (const cargo of tow.cargo) {
    cargo.invulnerable = Math.max(0, cargo.invulnerable - dt);
    const delta = towDelta(cargo, state.ship);
    const distance = Math.hypot(delta.x, delta.y);
    if (cargo.id === tow.tetherId && distance > TOW.breakDistance) {
      tow.tetherId = null;
      tow.message = 'Трос сорвался · E, чтобы зацепить снова';
    }
    if (cargo.id === tow.tetherId) {
      if (distance > TOW.slack) {
        let ax = 12 * (distance - TOW.slack) * delta.x / distance + 4 * (state.ship.vx - cargo.vx);
        let ay = 12 * (distance - TOW.slack) * delta.y / distance + 4 * (state.ship.vy - cargo.vy);
        const acceleration = Math.hypot(ax, ay);
        if (acceleration > TOW.maxAcceleration) {
          ax *= TOW.maxAcceleration / acceleration;
          ay *= TOW.maxAcceleration / acceleration;
        }
        cargo.vx += ax * dt; cargo.vy += ay * dt;
      }
    } else {
      cargo.vx *= Math.exp(-0.5 * dt); cargo.vy *= Math.exp(-0.5 * dt);
    }
    limitVelocity(cargo);
    cargo.x = wrap(cargo.x + cargo.vx * dt, WORLD.width);
    cargo.y = wrap(cargo.y + cargo.vy * dt, WORLD.height);
    if (cargo.invulnerable === 0 && state.asteroids.some(rock =>
      toroidalDistance(cargo, rock) < TOW.cargoRadius + RADII[rock.size])) {
      cargo.hp--;
      cargo.invulnerable = 1;
    }
  }
  // All cargo damage and timeout checks precede every delivery in this step.
  if (tow.cargo.some(c => c.hp <= 0)) {
    tow.reason = 'cargo-destroyed'; state.status = 'gameover'; return;
  }
  if (state.elapsed >= state.settings.durationSeconds) {
    tow.reason = 'timeout'; state.status = 'gameover'; return;
  }
  tow.cargo = tow.cargo.filter(cargo => {
    if (toroidalDistance(cargo, TOW.dock) > TOW.deliveryRadius
      || Math.hypot(cargo.vx, cargo.vy) > TOW.deliverySpeed) return true;
    tow.deliveredIds.push(cargo.id);
    if (tow.tetherId === cargo.id) tow.tetherId = null;
    state.score += 300;
    tow.message = 'Капсула ' + cargo.label + ' доставлена';
    return false;
  });
  if (tow.deliveredIds.length === 3) state.status = 'won';
}
