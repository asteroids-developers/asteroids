// A local gravitational field: it does not attract through the wrapped edges.
export const GRAVITY = Object.freeze({
  x: 710, y: 320, radius: 28,
  strength: 2800000, softening: 60, maxAcceleration: 300, shipSpeedLimit: 560,
  period: 15, warningSeconds: 2, surgeSeconds: 3, surgeMultiplier: 1.8,
});

export function gravityPhase(elapsed) {
  const cycle = elapsed % GRAVITY.period;
  if (elapsed >= GRAVITY.period && cycle < GRAVITY.surgeSeconds) return 'surge';
  return cycle >= GRAVITY.period - GRAVITY.warningSeconds ? 'warning' : 'calm';
}

export function applyGravity(body, elapsed, dt) {
  const dx = GRAVITY.x - body.x, dy = GRAVITY.y - body.y;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return;
  const multiplier = gravityPhase(elapsed) === 'surge' ? GRAVITY.surgeMultiplier : 1;
  const acceleration = Math.min(GRAVITY.maxAcceleration,
    GRAVITY.strength / (distance * distance + GRAVITY.softening ** 2)) * multiplier;
  body.vx += dx / distance * acceleration * dt;
  body.vy += dy / distance * acceleration * dt;
}

// Check the actual movement segment before wrapping, so fast bodies cannot
// tunnel through the core or accidentally collide across opposite field edges.
export function crossesGravityCore(from, to, radius = 0) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1,
    ((GRAVITY.x - from.x) * dx + (GRAVITY.y - from.y) * dy) / lengthSquared));
  return Math.hypot(from.x + dx * t - GRAVITY.x, from.y + dy * t - GRAVITY.y)
    <= GRAVITY.radius + radius;
}
