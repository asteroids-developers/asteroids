import { WORLD, toroidalDistance } from './world.js';
import { spawnWave } from './spawn.js';

export const ENDLESS_MODE = 'endless-boss';
export const MAX_HP = 3;
export const SKILLS = Object.freeze({
  plasma: { title: 'Плазменное ядро', icon: '◉', color: '#ffc57a',
    ranks: ['Пули ×2 · урон 2', 'Пули ×3 · урон 3', 'Пули ×4 · урон 4'] },
  regen: { title: 'Живой металл', icon: '✦', color: '#79f3ba',
    ranks: ['+1 HP каждые 12 с', '+1 HP каждые 9 с', '+1 HP каждые 6 с'] },
  shield: { title: 'Фазовая броня', icon: '⬡', color: '#b49aff',
    ranks: ['Щит 1,5 с · откат 16 с', 'Щит 2,2 с · откат 12 с', 'Щит 3 с · откат 9 с'] },
});
export const REGEN_INTERVAL = [0, 12, 9, 6];
export const SHIELD_DURATION = [0, 1.5, 2.2, 3];
export const SHIELD_COOLDOWN = [0, 16, 12, 9];

export function createEndless() {
  return { phase: 'rocks', points: 3, skills: { plasma: 0, regen: 0, shield: 0 },
    regenClock: 0, shieldTime: 0, shieldCooldown: 0, shieldHeld: false,
    boss: null, defeated: 0, phaseTime: 0, projectiles: [], beams: [], effects: [] };
}

export function emitEffect(state, kind, x, y, color, duration = 0.8) {
  const e = state.endless;
  e.effects.push({ id: state.nextId++, kind, x, y, color, age: 0, duration });
  if (e.effects.length > 100) e.effects.shift();
}

// UI actions are pure and never advance simulation clocks, even on pause.
export function learnSkill(previous, key, rank) {
  const e = previous.endless;
  if (!e || previous.status !== 'playing' || !Object.hasOwn(SKILLS, key)
    || e.points < 1 || rank !== e.skills[key] + 1 || rank > 3) return previous;
  const state = structuredClone(previous);
  state.endless.skills[key] = rank;
  state.endless.points--;
  if (key === 'regen') state.endless.regenClock = 0;
  emitEffect(state, 'upgrade', state.ship.x, state.ship.y, SKILLS[key].color, 1.5);
  return state;
}

export function nextEndlessWave(previous) {
  if (previous.status !== 'playing' || previous.endless?.phase !== 'upgrade') return previous;
  const state = structuredClone(previous);
  state.wave++;
  Object.assign(state.endless, { phase: 'rocks', phaseTime: 0, boss: null, projectiles: [], beams: [] });
  state.bullets = [];
  state.ship.invulnerable = Math.max(state.ship.invulnerable, 2);
  spawnWave(state);
  emitEffect(state, 'wave', state.ship.x, state.ship.y, '#83cfff', 1.8);
  return state;
}

export function prepareEndless(state, input, dt) {
  const e = state.endless;
  for (const fx of e.effects) fx.age += dt;
  e.effects = e.effects.filter(fx => fx.age < fx.duration);
  e.phaseTime += dt;
  e.shieldTime = Math.max(0, e.shieldTime - dt);
  e.shieldCooldown = Math.max(0, e.shieldCooldown - dt);
  if (input.dash && !e.shieldHeld && e.skills.shield && e.shieldCooldown <= 0) {
    e.shieldTime = SHIELD_DURATION[e.skills.shield];
    e.shieldCooldown = SHIELD_COOLDOWN[e.skills.shield];
    emitEffect(state, 'shield', state.ship.x, state.ship.y, '#b49aff', 0.7);
  }
  e.shieldHeld = Boolean(input.dash);
  if (e.skills.regen) {
    e.regenClock += dt;
    if (e.regenClock + 1e-8 >= REGEN_INTERVAL[e.skills.regen]) {
      e.regenClock = 0;
      if (state.ship.health < MAX_HP) {
        state.ship.health++;
        emitEffect(state, 'heal', state.ship.x, state.ship.y, '#79f3ba', 1.4);
      }
    }
  }
}

function segmentDistance(a, b, point) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a.x + t * dx - point.x, a.y + t * dy - point.y);
}

function bossShotHitsShip(shot, ship, shipDelta, dt) {
  // A boss projectile leaves the arena permanently. Only its still-visible
  // trajectory (and remaining lifetime) may cause damage.
  let end = Math.min(1, shot.ttl / dt);
  if (end <= 0) return false;
  for (const [axis, extent] of [['x', WORLD.width], ['y', WORLD.height]]) {
    if (shot[axis] < -shot.radius || shot[axis] > extent + shot.radius) return false;
    const travel = shot[axis === 'x' ? 'vx' : 'vy'] * dt;
    if (travel > 0) end = Math.min(end, (extent + shot.radius - shot[axis]) / travel);
    if (travel < 0) end = Math.min(end, (-shot.radius - shot[axis]) / travel);
  }
  const cuts = [0, end];
  for (const [axis, extent] of [['x', WORLD.width], ['y', WORLD.height]]) {
    if (!shipDelta[axis]) continue;
    for (const edge of [0, extent]) {
      const t = (edge - ship[axis]) / shipDelta[axis];
      if (t > 0 && t < end) cuts.push(t);
    }
  }
  cuts.sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1], b = cuts[i], middle = (a + b) / 2;
    // Choose the actual side occupied during this interval, rather than
    // testing against copies of the ship outside the arena.
    const offsetX = Math.floor((ship.x + shipDelta.x * middle) / WORLD.width) * WORLD.width;
    const offsetY = Math.floor((ship.y + shipDelta.y * middle) / WORLD.height) * WORLD.height;
    const relative = t => ({
      x: shot.x + shot.vx * dt * t - ship.x - shipDelta.x * t + offsetX,
      y: shot.y + shot.vy * dt * t - ship.y - shipDelta.y * t + offsetY,
    });
    if (segmentDistance(relative(a), relative(b), { x: 0, y: 0 }) <= shot.radius + 12) return true;
  }
  return false;
}

function fireBoss(state) {
  const e = state.endless, boss = e.boss;
  const speed = 175 + Math.min(220, state.wave * 12);
  if (boss.attack === 'beam') {
    e.beams.push({ x: boss.x, y: boss.y, angle: boss.aim, ttl: 0.4 });
  } else {
    const count = boss.attack === 'ring' ? 12 + Math.min(state.wave, 16) : 3 + Math.min(4, Math.floor(state.wave / 3));
    for (let i = 0; i < count; i++) {
      const angle = boss.attack === 'ring' ? i * Math.PI * 2 / count + boss.age * 0.25 : boss.aim + (i - (count - 1) / 2) * 0.19;
      e.projectiles.push({ x: boss.x + Math.cos(angle) * 62, y: boss.y + Math.sin(angle) * 62,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, ttl: 7, radius: 6 });
    }
  }
  boss.attackIndex++;
  boss.windup = 0;
  boss.cooldown = Math.max(0.65, 1.8 - state.wave * 0.055);
  emitEffect(state, 'muzzle', boss.x, boss.y, '#ff708c', 0.4);
}

export function advanceEndless(state, dt, damageShip, previousShip) {
  const e = state.endless;
  if (e.phase === 'rocks' && !state.asteroids.length) {
    e.phase = 'arrival'; e.phaseTime = 0; state.bullets = [];
    const hp = 12 + state.wave * 6;
    e.boss = { x: WORLD.width / 2, y: 120, radius: 58, hp, maxHp: hp,
      age: 0, cooldown: 1.1, windup: 0, attack: 'fan', attackIndex: 0, aim: Math.PI / 2, hitFlash: 0 };
    emitEffect(state, 'arrival', e.boss.x, e.boss.y, '#bd8dff', 2.4);
    return;
  }
  if (e.phase === 'arrival') {
    if (e.phaseTime >= 2.4) { e.phase = 'boss'; e.phaseTime = 0; }
    return;
  }
  if (e.phase === 'victory') {
    if (e.phaseTime >= 1.8) { e.phase = 'upgrade'; e.phaseTime = 0; }
    return;
  }
  if (e.phase !== 'boss') return;
  const boss = e.boss;
  boss.age += dt;
  boss.x = WORLD.width / 2 + Math.sin(boss.age * (0.45 + Math.min(0.5, state.wave * 0.025))) * 270;
  boss.y = 120 + Math.sin(boss.age * 0.8) * 32;
  boss.hitFlash = Math.max(0, boss.hitFlash - dt);
  for (const shot of state.bullets) {
    // Reconstruct the short unwrapped trajectory to detect grazing large shots.
    const start = { x: shot.x - shot.vx * dt, y: shot.y - shot.vy * dt };
    let hit = false;
    for (const dx of [-WORLD.width, 0, WORLD.width]) for (const dy of [-WORLD.height, 0, WORLD.height]) {
      if (segmentDistance(start, shot, { x: boss.x + dx, y: boss.y + dy }) < boss.radius + (shot.radius || 2)) hit = true;
    }
    if (hit) {
      boss.hp = Math.max(0, boss.hp - (shot.damage || 1)); shot.ttl = 0; boss.hitFlash = 0.15;
      emitEffect(state, 'hit', shot.x, shot.y, '#ffd59a', 0.45);
    }
  }
  state.bullets = state.bullets.filter(shot => shot.ttl > 0);
  if (boss.windup > 0) {
    boss.windup = Math.max(0, boss.windup - dt);
    if (boss.windup <= 1e-8) fireBoss(state);
  } else {
    boss.cooldown -= dt;
    if (boss.cooldown <= 0) {
      boss.attack = ['fan', 'ring', 'beam'][boss.attackIndex % 3];
      boss.aim = Math.atan2(state.ship.y - boss.y, state.ship.x - boss.x);
      boss.windup = 0.95;
    }
  }
  // Split actual ship transfers at the seams; enemy shots never wrap.
  const shipDelta = { x: state.ship.x - previousShip.x, y: state.ship.y - previousShip.y };
  shipDelta.x -= WORLD.width * Math.round(shipDelta.x / WORLD.width);
  shipDelta.y -= WORLD.height * Math.round(shipDelta.y / WORLD.height);
  let hit = toroidalDistance(state.ship, boss) < boss.radius + 12;
  for (const shot of e.projectiles) {
    const collided = bossShotHitsShip(shot, previousShip, shipDelta, dt);
    shot.x += shot.vx * dt; shot.y += shot.vy * dt; shot.ttl -= dt;
    if (collided) { hit = true; shot.ttl = 0; }
  }
  e.projectiles = e.projectiles.filter(shot => shot.ttl > 0
    && shot.x >= -shot.radius && shot.x <= WORLD.width + shot.radius
    && shot.y >= -shot.radius && shot.y <= WORLD.height + shot.radius);
  for (const beam of e.beams) {
    const end = { x: beam.x + Math.cos(beam.angle) * 1400, y: beam.y + Math.sin(beam.angle) * 1400 };
    if (segmentDistance(beam, end, state.ship) < 22) hit = true;
    beam.ttl -= dt;
  }
  e.beams = e.beams.filter(beam => beam.ttl > 0);
  if (hit) damageShip(state);
  // A fatal simultaneous hit always takes precedence over the reward.
  if (boss.hp <= 0 && state.status === 'playing') {
    e.phase = 'victory'; e.phaseTime = 0; e.points += 2; e.defeated++;
    state.score += 500 * state.wave;
    e.projectiles = []; e.beams = []; state.bullets = [];
    emitEffect(state, 'death', boss.x, boss.y, '#ffc57a', 2.5);
  }
}
