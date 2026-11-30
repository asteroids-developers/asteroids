export const WORLD = Object.freeze({ width: 960, height: 640 });
export const RADII = Object.freeze({ 1: 14, 2: 25, 3: 42 });

export function wrap(value, limit) {
  return ((value % limit) + limit) % limit;
}

export function wrappedDelta(delta, limit) {
  return wrap(delta + limit / 2, limit) - limit / 2;
}

export function toroidalDistance(a, b) {
  return Math.hypot(wrappedDelta(a.x - b.x, WORLD.width), wrappedDelta(a.y - b.y, WORLD.height));
}
