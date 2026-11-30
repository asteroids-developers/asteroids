import { WORLD, wrap, toroidalDistance } from './world.js';
import { makeAsteroid, random } from './spawn.js';

export const DESKTOP = Object.freeze({
  windowsRequired: 12, bossHealth: 6, shortcutSeconds: 6, shortcutRadius: 180,
  windowWidth: 106, windowHeight: 70, beamWarning: 1.1, beamActive: 0.4,
});

export function createDesktop() {
  return { phase: 'windows', closed: 0, directCloses: 0, shortcutCooldown: 0,
    shortcutHeld: false, flash: 0, notice: 'Рабочий стол не отвечает. Закройте 12 окон.',
    boss: null, beam: null, beamCountdown: 2.5, reason: null };
}

// The visible windows stay axis-aligned, including their close-button hitboxes.
export function windowOffset(body, target) {
  return { x: wrap(body.x - target.x + WORLD.width / 2, WORLD.width) - WORLD.width / 2,
    y: wrap(body.y - target.y + WORLD.height / 2, WORLD.height) - WORLD.height / 2 };
}

function closeWindow(state, rock, direct = false) {
  state.asteroids = state.asteroids.filter(other => other.id !== rock.id);
  state.desktop.closed++;
  state.desktop.directCloses += Number(direct);
  state.destroyed++;
  state.score += direct ? 150 : 75;
  state.desktop.notice = direct ? 'Точно в ×! Процесс завершён. +150' : 'Окно закрыто. +75';
}

export function prepareDesktop(state, input, dt) {
  const desktop = state.desktop;
  desktop.flash = Math.max(0, desktop.flash - dt);
  desktop.shortcutCooldown = Math.max(0, desktop.shortcutCooldown - dt);
  if (input.dash && !desktop.shortcutHeld && desktop.shortcutCooldown <= 0) {
    desktop.shortcutCooldown = DESKTOP.shortcutSeconds;
    desktop.flash = 0.5;
    // The renderer paints later windows on top, so they receive the shot first.
    for (const rock of [...state.asteroids].reverse()) {
      if (toroidalDistance(rock, state.ship) <= DESKTOP.shortcutRadius) closeWindow(state, rock);
    }
    state.ship.invulnerable = Math.max(state.ship.invulnerable, 0.5);
    desktop.notice = 'Принудительное закрытие: окна рядом убраны. Защита 0,5 с.';
  }
  desktop.shortcutHeld = Boolean(input.dash);
}

function insideBoss(body, boss, padding = 0) {
  return Math.abs(body.x - boss.x) <= 180 + padding && Math.abs(body.y - boss.y) <= 70 + padding;
}

export function bossButton(boss) {
  return { x: boss.x + 90, y: boss.y + 52, width: 136, height: 36 };
}

export function resolveDesktopHits(state, damageShip) {
  const desktop = state.desktop;
  const spent = new Set();
  for (const shot of state.bullets) {
    const boss = desktop.boss;
    if (boss && insideBoss(shot, boss)) {
      spent.add(shot.id);
      const button = bossButton(boss);
      if (!desktop.beam && boss.health > 0 && Math.abs(shot.x - button.x) <= button.width / 2
        && Math.abs(shot.y - button.y) <= button.height / 2) {
        boss.health--;
        state.score += 100;
        desktop.notice = boss.health > 0 ? 'Завершение процесса… ' + boss.health + ' / 6' : 'Процесс завершён.';
      } else desktop.notice = desktop.beam ? 'Процесс занят: переждите сканирование.' : 'Цельтесь в кнопку «Завершить».';
      continue;
    }
    for (const rock of [...state.asteroids]) {
      const offset = windowOffset(shot, rock);
      if (Math.abs(offset.x) > DESKTOP.windowWidth / 2 + 2 || Math.abs(offset.y) > DESKTOP.windowHeight / 2 + 2) continue;
      spent.add(shot.id);
      const direct = Math.abs(offset.x - 41) <= 12 && Math.abs(offset.y + 23) <= 12;
      rock.desktopHits = (rock.desktopHits || 0) + 1;
      if (direct || rock.desktopHits >= 3) closeWindow(state, rock, direct);
      else desktop.notice = 'Окно не отвечает. Попадите в × или стреляйте ещё.';
      break;
    }
  }
  state.bullets = state.bullets.filter(shot => !spent.has(shot.id));
  const collision = state.asteroids.some(rock => {
    const offset = windowOffset(state.ship, rock);
    return Math.abs(offset.x) < DESKTOP.windowWidth / 2 + 10 && Math.abs(offset.y) < DESKTOP.windowHeight / 2 + 10;
  });
  if (collision || (desktop.boss && insideBoss(state.ship, desktop.boss, 10))) damageShip(state);
}

function spawnWindow(state) {
  if (state.asteroids.length >= 8) return;
  for (let attempt = 0; attempt < 30; attempt++) {
    const position = { x: random(state) * WORLD.width, y: random(state) * WORLD.height };
    if (toroidalDistance(position, state.ship) < 200 || state.asteroids.some(rock => toroidalDistance(position, rock) < 120)) continue;
    state.asteroids.push(makeAsteroid(state, position.x, position.y, 3));
    return;
  }
}

export function advanceDesktop(state, dt, damageShip) {
  const desktop = state.desktop;
  if (state.elapsed >= state.settings.durationSeconds) {
    desktop.reason = 'timeout';
    state.status = 'gameover';
    return;
  }
  if (desktop.phase === 'windows') {
    if (desktop.closed >= DESKTOP.windowsRequired) {
      desktop.phase = 'boss';
      desktop.boss = { x: WORLD.width / 2, y: 140, health: DESKTOP.bossHealth };
      state.asteroids = [];
      state.bullets = [];
      desktop.notice = 'Диспетчер задач захватил управление. Стреляйте в «Завершить»!';
    } else {
      state.spawnCountdown -= dt;
      if (state.spawnCountdown <= 0) {
        spawnWindow(state);
        state.spawnCountdown += state.settings.spawnIntervalSeconds;
      }
    }
    return;
  }
  desktop.boss.x = WORLD.width / 2 + Math.sin(state.elapsed * 0.65) * 180;
  if (desktop.beam) {
    desktop.beam.age += dt;
    if (desktop.beam.age >= 0 && desktop.beam.age < DESKTOP.beamActive
      && Math.abs(state.ship.x - desktop.beam.x) < 42) damageShip(state);
    if (desktop.beam.age >= DESKTOP.beamActive) desktop.beam = null;
  } else {
    desktop.beamCountdown -= dt;
    if (desktop.beamCountdown <= 0) {
      desktop.beam = { x: state.ship.x, age: -DESKTOP.beamWarning };
      desktop.beamCountdown = 2.5;
      desktop.notice = 'Сканирование! Уйдите с отмеченной полосы.';
    }
  }
  if (state.status === 'playing' && desktop.boss.health <= 0) {
    state.status = 'won';
    state.score += 1000;
  }
}
