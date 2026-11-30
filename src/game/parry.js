import { WORLD } from './world.js';

export const PARRY = Object.freeze({ radius: 42, window: 0.22, cooldown: 0.9, speed: 650, ttl: 2, target: 2 });
const EPS = 1e-10;

export function createParry() {
  return { remaining: 0, cooldown: 0, held: false, returned: 0, reflected: [], reason: null };
}

// Earliest intersection of relative linear motion with a circle, within [lo, hi].
export function circleEntry(x, y, dx, dy, radius, lo = 0, hi = 1) {
  if (hi < lo) return null;
  const px = x + dx * lo, py = y + dy * lo;
  if (px * px + py * py <= radius * radius + EPS) return lo;
  const a = dx * dx + dy * dy;
  if (a < EPS) return null;
  const b = 2 * (x * dx + y * dy), c = x * x + y * y - radius * radius;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < -EPS) return null;
  const t = (-b - Math.sqrt(Math.max(0, discriminant))) / (2 * a);
  return t >= lo - EPS && t <= hi + EPS ? Math.max(lo, Math.min(hi, t)) : null;
}

// Clip a path to the visible field. Shots never use toroidal distances.
function visibleInterval(x, y, dx, dy, hi = 1) {
  let lo = 0;
  for (const [p, d, limit] of [[x, dx, WORLD.width], [y, dy, WORLD.height]]) {
    if (Math.abs(d) < EPS) { if (p < 0 || p > limit) return null; }
    else {
      const a = -p / d, b = (limit - p) / d;
      lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
    }
  }
  return hi >= lo ? [lo, hi] : null;
}

export function reflectedVelocity(position, ufo, angle) {
  let aim = angle;
  if (ufo && ufo.x >= 0 && ufo.x <= WORLD.width && ufo.y >= 0 && ufo.y <= WORLD.height) {
    const x = ufo.x - position.x, y = ufo.y - position.y;
    const a = ufo.vx ** 2 - PARRY.speed ** 2, b = 2 * x * ufo.vx, c = x * x + y * y;
    const discriminant = b * b - 4 * a * c;
    const roots = Math.abs(a) < EPS ? (Math.abs(b) > EPS ? [-c / b] : [])
      : discriminant >= 0 ? [(-b - Math.sqrt(discriminant)) / (2 * a), (-b + Math.sqrt(discriminant)) / (2 * a)] : [];
    const t = roots.filter(t => t > EPS && Number.isFinite(t)).sort((a, b) => a - b)[0];
    if (t !== undefined) aim = Math.atan2(y, x + ufo.vx * t);
  }
  return { vx: Math.cos(aim) * PARRY.speed, vy: Math.sin(aim) * PARRY.speed };
}

export function prepareParry(state, input) {
  const parry = state.parry;
  if (input.fire && !parry.held && parry.cooldown <= EPS) {
    parry.remaining = PARRY.window;
    parry.cooldown = PARRY.cooldown;
  }
  parry.held = Boolean(input.fire);
}

export function advanceParry(state, previous, dt) {
  const parry = state.parry;
  const activeUntil = Math.min(1, parry.remaining / dt);
  const intercepted = new Set();
  const shots = parry.reflected.map(shot => ({ shot, start: 0 }));
  // Use the unwrapped ship path, clipping each image to the visible field. This
  // splits a wrap instead of sweeping a false diagonal across the whole arena.
  const shipDx = state.ship.vx * dt, shipDy = state.ship.vy * dt;
  for (const enemy of previous.enemyBullets) {
    const dx = enemy.vx * dt, dy = enemy.vy * dt;
    const visible = visibleInterval(enemy.x, enemy.y, dx, dy, Math.min(activeUntil, enemy.ttl / dt));
    if (!visible || parry.remaining <= EPS) continue;
    let impact = null;
    for (const ox of [-WORLD.width, 0, WORLD.width]) for (const oy of [-WORLD.height, 0, WORLD.height]) {
      const sx = previous.ship.x + ox, sy = previous.ship.y + oy;
      const shipVisible = visibleInterval(sx, sy, shipDx, shipDy);
      if (!shipVisible) continue;
      const t = circleEntry(enemy.x - sx, enemy.y - sy, dx - shipDx, dy - shipDy,
        PARRY.radius, Math.max(visible[0], shipVisible[0]), Math.min(visible[1], shipVisible[1]));
      if (t !== null && (impact === null || t < impact)) impact = t;
    }
    if (impact === null) continue;
    intercepted.add(enemy.id);
    const position = { x: enemy.x + dx * impact, y: enemy.y + dy * impact };
    const ufo = state.ufo && { ...state.ufo, x: state.ufo.x - state.ufo.vx * dt * (1 - impact) };
    const shot = { id: state.nextId++, ...position, ...reflectedVelocity(position, ufo, state.ship.angle), ttl: PARRY.ttl };
    shots.push({ shot, start: impact });
  }
  // A newly fired enemy shot exists only at the end of this step.
  if (activeUntil >= 1 && parry.remaining > EPS) {
    const oldIds = new Set(previous.enemyBullets.map(shot => shot.id));
    for (const enemy of state.enemyBullets) {
      if (oldIds.has(enemy.id) || Math.hypot(enemy.x - state.ship.x, enemy.y - state.ship.y) > PARRY.radius) continue;
      intercepted.add(enemy.id);
      shots.push({ shot: { id: state.nextId++, x: enemy.x, y: enemy.y,
        ...reflectedVelocity(enemy, state.ufo, state.ship.angle), ttl: PARRY.ttl }, start: 1 });
    }
  }
  state.enemyBullets = state.enemyBullets.filter(shot => !intercepted.has(shot.id));
  parry.reflected = [];
  for (const { shot, start } of shots) {
    const time = dt * (1 - start);
    const dx = shot.vx * time, dy = shot.vy * time;
    const visible = visibleInterval(shot.x, shot.y, dx, dy, Math.min(1, shot.ttl / time));
    if (state.ufo && visible) {
      const ufoX = state.ufo.x - state.ufo.vx * time;
      const impact = circleEntry(shot.x - ufoX, shot.y - state.ufo.y,
        dx - state.ufo.vx * time, dy, 27, visible[0], visible[1]);
      if (impact !== null) {
        state.ufo = null; state.ufoCountdown = 5;
        state.score += 200; state.ufosDestroyed++; parry.returned++;
        continue;
      }
    }
    shot.x += dx; shot.y += dy; shot.ttl -= time;
    if (shot.ttl > EPS && shot.x >= 0 && shot.x <= WORLD.width && shot.y >= 0 && shot.y <= WORLD.height) parry.reflected.push(shot);
  }
  parry.remaining = Math.max(0, parry.remaining - dt);
  parry.cooldown = Math.max(0, parry.cooldown - dt);
}
