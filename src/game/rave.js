import { WORLD } from './world.js';

export const RAVE = Object.freeze({
  bpm: 120, beatSeconds: 0.5, windowSeconds: 0.13, syncRequired: 16, missPenalty: 2,
  warningSeconds: 1, ringSpeed: 220, ringWidth: 18,
});

export function createRave() {
  return { beat: 0, phase: 0, sync: 0, combo: 0, bestCombo: 0, shields: 0,
    lastScoredBeat: -1, fireHeld: false, thrustHeld: false,
    pulse: 0, feedback: '', feedbackRemaining: 0, rings: [], reason: null };
}

// The simulation clock is also the score's musical clock. Audio is an adapter.
export function prepareRave(state, input, dt) {
  const rave = state.rave;
  rave.pulse = Math.max(0, rave.pulse - dt);
  rave.feedbackRemaining = Math.max(0, rave.feedbackRemaining - dt);
  const beat = Math.round(state.elapsed / RAVE.beatSeconds);
  const onBeat = Math.abs(state.elapsed - beat * RAVE.beatSeconds) <= RAVE.windowSeconds + 1e-9;
  const fire = Boolean(input.firePressed) || (Boolean(input.fire) && !rave.fireHeld);
  const thrust = Boolean(input.thrust) && !rave.thrustHeld;
  rave.fireHeld = Boolean(input.fire);
  rave.thrustHeld = Boolean(input.thrust);
  if (onBeat && (fire || thrust)) {
    // Repeated taps inside one beat cannot farm charge or score.
    if (fire && rave.lastScoredBeat !== beat) {
      rave.lastScoredBeat = beat;
      rave.sync++;
      rave.combo++;
      rave.bestCombo = Math.max(rave.bestCombo, rave.combo);
      if (rave.combo % 8 === 0) rave.shields = Math.min(2, rave.shields + 1);
      rave.feedback = 'В ритм!';
      rave.feedbackRemaining = 0.4;
      rave.pulse = 0.24;
      state.ship.invulnerable = Math.max(state.ship.invulnerable, 0.24);
      state.ship.cooldown = 0;
      state.score += 25 * Math.min(rave.combo, 8);
    }
    if (thrust) {
      state.ship.vx += Math.cos(state.ship.angle) * 110;
      state.ship.vy += Math.sin(state.ship.angle) * 110;
    }
  } else if (fire) {
    rave.combo = 0;
    rave.sync = Math.max(0, rave.sync - RAVE.missPenalty);
    rave.feedback = 'Мимо бита: −' + RAVE.missPenalty;
    rave.feedbackRemaining = 0.4;
  }
  return { ...input, fire };
}

export function advanceRave(state, dt, damageShip) {
  const rave = state.rave;
  const beat = Math.floor((state.elapsed + 1e-9) / RAVE.beatSeconds);
  for (let index = rave.beat + 1; index <= beat; index++) {
    // A warning starts two beats before each eight-beat drop.
    if (index % 8 === 6) {
      const bar = Math.floor(index / 8);
      rave.rings.push({ id: state.nextId++, x: bar % 2 ? 720 : 240,
        y: bar % 3 ? 420 : 220, born: index * RAVE.beatSeconds, radius: 0, hit: false });
    }
  }
  rave.beat = beat;
  rave.phase = (state.elapsed / RAVE.beatSeconds) % 1;
  for (const ring of rave.rings) {
    const age = state.elapsed - ring.born - RAVE.warningSeconds;
    const oldRadius = ring.radius;
    ring.radius = Math.max(0, age * RAVE.ringSpeed);
    if (age < 0 || ring.hit) continue;
    const distance = Math.hypot(state.ship.x - ring.x, state.ship.y - ring.y);
    const collisionWidth = RAVE.ringWidth / 2 + 12 + 1e-9;
    if (distance >= oldRadius - collisionWidth
      && distance <= ring.radius + collisionWidth) {
      ring.hit = true;
      damageShip(state);
    }
  }
  rave.rings = rave.rings.filter(ring => ring.radius < Math.hypot(WORLD.width, WORLD.height));
  if (state.status !== 'playing') return;
  if (state.elapsed >= state.settings.durationSeconds) {
    state.status = rave.sync >= RAVE.syncRequired ? 'won' : 'gameover';
    if (state.status === 'gameover') rave.reason = 'no-sync';
  }
}
