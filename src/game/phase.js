export const PHASE_COOLDOWN = 0.8;

export function createPhase(state) {
  state.asteroids.forEach((rock, index) => { rock.layer = index % 2; });
  return { layer: 0, cooldown: 0, pressed: false };
}

export function preparePhase(state, input, dt) {
  const phase = state.phase;
  phase.cooldown = Math.max(0, phase.cooldown - dt);
  // Avoid a floating-point residue delaying the exact 0.8-second boundary.
  if (phase.cooldown < 1e-9) phase.cooldown = 0;
  if (input.phase && !phase.pressed && phase.cooldown === 0) {
    phase.layer = 1 - phase.layer;
    phase.cooldown = PHASE_COOLDOWN;
  }
  phase.pressed = Boolean(input.phase);
}

export function sameLayer(state, body, rock) {
  return !state.phase || body.layer === rock.layer;
}
