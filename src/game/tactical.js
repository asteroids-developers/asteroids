// Rotation uses the caller's bounded step; every world clock uses this scale.
export const TACTICAL_SLOW_SCALE = 0.08;

export function tacticalTimeScale(input = {}) {
  return input.thrust || input.fire ? 1 : TACTICAL_SLOW_SCALE;
}
