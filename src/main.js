import './style.css';
import { createGame, stepGame, WORLD, RADII } from './game/core.js';
import { createRenderer } from './render.js';
import { missions } from './missions/catalog.js';
import { RALLY } from './game/rally.js';
import { createHighScores } from './high-scores.js';

const canvas = document.querySelector('#game');
const render = createRenderer(canvas);
const overlay = document.querySelector('#overlay');
const startButton = document.querySelector('#start');
const pauseButton = document.querySelector('#pause');
const oiiaTrack = document.querySelector('#oiia-track');
oiiaTrack.volume = 0.35;
const status = document.querySelector('[data-testid="game-status"]');
const score = document.querySelector('[data-testid="score"]');
const bestScore = document.querySelector('[data-testid="best-score"]');
const highScores = createHighScores();
const lives = document.querySelector('[data-testid="lives"]');
const fieldValue = document.querySelector('[data-testid="field-value"]');
const fieldLabel = document.querySelector('#field-label');
const objective = document.querySelector('[data-testid="objective"]');
const objectiveProgress = document.querySelector('[data-testid="objective-progress"]');
const missionProgress = document.querySelector('#mission-progress');
const rallyHud = document.querySelector('#rally-hud');
const rallyStage = document.querySelector('#rally-stage');
const overlayTitle = document.querySelector('#overlay-title');
const overlayCopy = document.querySelector('#overlay-copy');
const overlayTag = document.querySelector('#overlay-tag');
const controlScheme = document.querySelector('#control-scheme');
const turnKeys = document.querySelector('#turn-keys');
const turnPointer = document.querySelector('#turn-pointer');
const controlNote = document.querySelector('#control-note');
const missionPicker = document.createElement('select');
missionPicker.setAttribute('aria-label', 'Миссия');
for (const mission of missions) {
  const option = document.createElement('option');
  option.value = mission.id;
  option.textContent = mission.title;
  missionPicker.append(option);
}
document.querySelector('#mission-picker').append(missionPicker);
const requestedMission = new URLSearchParams(window.location.search).get('mission');
let settings = missions.find(mission => mission.id === requestedMission)
  || missions.find(mission => mission.id === 'first-flight') || missions[0];
missionPicker.value = settings.id;
let state = createGame(settings);
let mode = 'ready';
const held = new Set();
let accumulator = 0;
let previousTime = 0;
// Last client coordinates of the pointer: the field can move under it after a
// scroll or resize, so the logical aim point is recomputed for every input.
let pointerClient = null;
let pointerAim = false;

// The scheme is a preference, not part of a run: it may change mid-flight.
function updateControlScheme() {
  pointerAim = controlScheme.value === 'pointer';
  turnKeys.hidden = pointerAim;
  turnPointer.hidden = !pointerAim;
  controlNote.textContent = pointerAim
    ? 'Курсор над полем задаёт курс, W — тяга. Корабль проходит сквозь края поля.'
    : 'Также: A/D — поворот, W — тяга. Корабль проходит сквозь края поля.';
  if (pointerAim) pointerClient = null;
  // Changing the scheme during a flight must not leave keyboard focus in the menu.
  if (mode === 'playing') canvas.focus();
}

function trackPointer(event) {
  pointerClient = { x: event.clientX, y: event.clientY };
}

function pointerTarget() {
  if (!pointerAim || !pointerClient) return undefined;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return undefined;
  const x = (pointerClient.x - rect.left) * WORLD.width / rect.width;
  const y = (pointerClient.y - rect.top) * WORLD.height / rect.height;
  return x >= 0 && x <= WORLD.width && y >= 0 && y <= WORLD.height ? { x, y } : undefined;
}

function input() {
  return {
    left: !pointerAim && (held.has('ArrowLeft') || held.has('KeyA')),
    right: !pointerAim && (held.has('ArrowRight') || held.has('KeyD')),
    pointer: pointerTarget(),
    thrust: held.has('ArrowUp') || held.has('KeyW'),
    fire: held.has('Space'),
    dash: held.has('ShiftLeft') || held.has('ShiftRight'),
  };
}

function updateHud() {
  score.textContent = state.score;
  lives.textContent = state.lives;
  const legacy = state.settings.mode === 'waves';
  fieldLabel.textContent = legacy ? 'ВОЛНА' : 'АСТЕРОИДЫ';
  fieldValue.textContent = legacy ? state.wave : state.asteroids.filter(rock => rock.x + RADII[rock.size] >= 0 && rock.x - RADII[rock.size] <= WORLD.width).length;
  missionProgress.hidden = legacy;
  rallyHud.hidden = !state.rally;
  if (state.rally) {
    const rally = state.rally;
    const stages = { collect: '01 / ПРИГЛАШЕНИЯ', storm: '02 / ДИСКО-ШТОРМ', escape: '03 / ДРИМХАУС' };
    rallyStage.textContent = stages[rally.phase];
    document.querySelector('#rally-hearts').textContent = Math.min(rally.hearts, RALLY.heartsRequired) + ' / ' + RALLY.heartsRequired;
    document.querySelector('#rally-shield').textContent = '♥'.repeat(rally.shields) || 'нет';
    document.querySelector('#rally-dash').textContent = rally.dashCooldown > 0 ? rally.dashCooldown.toFixed(1) + ' с' : 'SHIFT · ГОТОВ';
    document.querySelector('#rally-power').textContent = rally.powerRemaining > 0 ? 'ТРОЙНОЙ · ' + Math.ceil(rally.powerRemaining) + ' с' : 'обычный';
    objective.textContent = rally.phase === 'collect' ? 'Соберите 3 сердца-приглашения'
      : rally.phase === 'storm' ? 'Переживите диско-шторм · ' + Math.ceil(Math.max(0, RALLY.stormSeconds - rally.phaseElapsed)) + ' с'
      : 'Портал открыт! Летите к Дримхаусу →';
    objectiveProgress.textContent = 'До закрытия: ' + Math.ceil(Math.max(0, state.settings.durationSeconds - state.elapsed)) + ' с';
    missionProgress.max = state.settings.durationSeconds;
    missionProgress.value = state.settings.durationSeconds - state.elapsed;
  } else if (state.settings.mode === 'clear') {
    const total = state.settings.asteroidCount * 7;
    objective.textContent = 'Очистите одну волну';
    objectiveProgress.textContent = 'Попадания: ' + state.destroyed + ' / ' + total;
    missionProgress.max = total;
    missionProgress.value = state.destroyed;
  } else if (state.settings.mode === 'survival') {
    objective.textContent = (state.settings.ufoEnabled ? 'Переживите атаку НЛО · ' : 'Продержитесь ') + state.settings.durationSeconds + ' секунд';
    objectiveProgress.textContent = 'Осталось ' + Math.ceil(Math.max(0, state.settings.durationSeconds - state.elapsed)) + ' с' + (state.settings.ufoEnabled ? ' · НЛО сбито: ' + state.ufosDestroyed : '');
    missionProgress.max = state.settings.durationSeconds;
    missionProgress.value = state.elapsed;
  } else {
    objective.textContent = 'Продержитесь как можно дольше';
    objectiveProgress.textContent = 'Волна ' + state.wave;
  }
}

function finish() {
  bestScore.textContent = highScores.record(settings.id, state.score);
  missionPicker.disabled = false;
  mode = 'ended';
  held.clear();
  const won = state.status === 'won';
  status.textContent = won ? 'Миссия выполнена' : 'Полёт завершён';
  overlayTitle.textContent = state.rally ? (won ? 'Hi, Barbie! Ты дома.' : 'Вечеринка подождёт') : status.textContent;
  overlayTag.textContent = won ? 'ЦЕЛЬ ДОСТИГНУТА' : 'РАЗБОР ВЫЛЕТА';
  const result = state.settings.mode === 'survival' ? (state.settings.ufoEnabled ? 'Вы пережили атаку НЛО.' : 'Вы выдержали весь поток.') : 'Сектор очищен.';
  overlayCopy.textContent = state.rally
    ? (won ? 'Приглашения собраны, шторм пройден, Дримхаус спасён от скуки. '
      : state.rally.reason === 'timeout' ? 'Время вышло: портал закрылся. Собирайте сердца — они дают щит и перезаряжают рывок. '
      : 'Щит закончился. Подбирайте сердца и используйте Shift, чтобы проскочить опасный участок. ') + 'Ваш результат: ' + state.score + ' очков.'
    : (won ? result + ' ' : '') + 'Ваш результат: ' + state.score + ' очков.';
  startButton.textContent = won ? 'Повторить миссию' : 'Начать заново';
  pauseButton.disabled = true;
  overlay.hidden = false;
  startButton.focus();
}

function advance(controls = input(), dt = 1 / 60) {
  state = stepGame(state, controls, dt);
  updateHud();
  if (state.status !== 'playing' && mode === 'playing') finish();
}

function start() {
  if (!document.body.classList.contains('flight-effects-active')) {
    document.body.classList.add('flight-effects-active');
    window.setTimeout(() => {
      const cats = document.querySelector('.oiia-cats');
      const mirroredCats = cats.cloneNode(true);
      const invertedCats = cats.cloneNode(true);
      mirroredCats.classList.add('oiia-cats-mirrored');
      invertedCats.classList.add('oiia-cats-inverted');
      cats.after(mirroredCats, invertedCats);
      document.body.classList.add('flight-effects-surge');
    }, 30_000);
  }
  if (oiiaTrack.paused) {
    oiiaTrack.play().catch(error => console.warn('Не удалось запустить трек OIIA.', error));
  }
  missionPicker.disabled = true;
  state = createGame(settings);
  mode = 'playing';
  accumulator = 0;
  held.clear();
  overlay.hidden = true;
  pauseButton.disabled = false;
  pauseButton.textContent = 'Пауза';
  status.textContent = 'Полёт идёт';
  updateHud();
  canvas.focus();
}

function togglePause() {
  if (mode !== 'playing' && mode !== 'paused') return;
  mode = mode === 'playing' ? 'paused' : 'playing';
  held.clear();
  accumulator = 0;
  pauseButton.textContent = mode === 'paused' ? 'Продолжить' : 'Пауза';
  status.textContent = mode === 'paused' ? 'Пауза' : 'Полёт идёт';
  if (mode === 'playing') canvas.focus();
}

function updateMissionBriefing() {
  bestScore.textContent = highScores.get(settings.id);
  document.documentElement.dataset.theme = settings.theme;
  document.querySelector('#mission-title').textContent = settings.title;
  document.querySelector('#mission-description').textContent = settings.description;
  document.querySelector('#mission-difficulty').textContent = settings.mode === 'dream-rally' ? '3 этапа · ' + settings.durationSeconds + ' с' : settings.mode === 'clear' ? 'Одна волна' : settings.mode === 'survival' ? 'Поток · ' + settings.durationSeconds + ' с' : 'Бесконечные волны';
  document.querySelector('#dash-control').hidden = settings.mode !== 'dream-rally';
  overlayCopy.textContent = settings.description;
  document.querySelector('#flight-label').textContent = 'МИССИЯ / ' + settings.title.toUpperCase();
}

missionPicker.addEventListener('change', () => {
  settings = missions.find(mission => mission.id === missionPicker.value);
  state = createGame(settings);
  mode = 'ready';
  held.clear();
  accumulator = 0;
  overlayTitle.textContent = 'Готовы к вылету?';
  overlayTag.textContent = 'ПРЕДПОЛЁТНЫЙ БРИФИНГ';
  overlayCopy.textContent = settings.description;
  startButton.textContent = 'Начать полёт';
  overlay.hidden = false;
  pauseButton.disabled = true;
  status.textContent = 'Ожидание старта';
  updateMissionBriefing();
  updateHud();
});
startButton.addEventListener('click', start);
pauseButton.addEventListener('click', togglePause);
controlScheme.addEventListener('change', updateControlScheme);
window.addEventListener('pointermove', trackPointer);
// Touch has no hover: a tap also tells the ship where to look.
window.addEventListener('pointerdown', trackPointer);
// Leaving the window can end the movement without a final pointermove.
const releasePointer = () => { pointerClient = null; };
document.addEventListener('pointerout', event => {
  if (event.relatedTarget === null) releasePointer();
});
document.addEventListener('pointerleave', releasePointer, true);
document.addEventListener('pointercancel', releasePointer);
const gameKeys = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'KeyA', 'KeyD', 'KeyW', 'Space', 'ShiftLeft', 'ShiftRight']);
window.addEventListener('keydown', event => {
  if (event.target.closest?.('button, select, input, textarea, a')) return;
  if (event.code === 'KeyP' && !event.repeat) {
    event.preventDefault();
    togglePause();
  } else if (gameKeys.has(event.code) && mode === 'playing') {
    event.preventDefault();
    held.add(event.code);
  }
});
window.addEventListener('keyup', event => held.delete(event.code));
window.addEventListener('blur', () => { if (mode === 'playing') togglePause(); held.clear(); pointerClient = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'playing') togglePause(); });

function frame(timestamp) {
  const delta = previousTime ? Math.min((timestamp - previousTime) / 1000, 0.1) : 0;
  previousTime = timestamp;
  if (mode === 'playing') {
    accumulator += delta;
    while (accumulator >= 1 / 60 && mode === 'playing') {
      advance();
      accumulator -= 1 / 60;
    }
  }
  render(state, mode === 'playing' && input().thrust, settings.theme);
  requestAnimationFrame(frame);
}
updateMissionBriefing();
updateControlScheme();
updateHud();
requestAnimationFrame(frame);

// This branch is eliminated from production builds.
if (import.meta.env.MODE === 'test') {
  window.__ASTEROIDS_TEST__ = {
    getState: () => structuredClone(state),
    setState: value => { state = structuredClone(value); updateHud(); },
    advance: () => advance({}, 1 / 60),
  };
}
