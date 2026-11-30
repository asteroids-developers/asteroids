import { createRescueUI } from './beyond-frame-ui.js';
import { createActionLatch } from './action-latch.js';
import './style.css';
import { createGame, stepGame, WORLD, RADII } from './game/core.js';
import { createRenderer } from './render.js';
import { missions } from './missions/catalog.js';
import { TOW } from './game/tow.js';
import { RALLY } from './game/rally.js';
import { GRAVITY, gravityPhase } from './game/gravity.js';
import { ESCAPE_MODE, ESCAPE_SECONDS } from './game/asteroid-escape.js';
import { createHighScores } from './high-scores.js';

const canvas = document.querySelector('#game');
const render = createRenderer(canvas);
const overlay = document.querySelector('#overlay');
const startButton = document.querySelector('#start');
const pauseButton = document.querySelector('#pause');
const switchButton = document.querySelector('#switch-mode');
const escapeCountdown = document.querySelector('#escape-countdown');
const flightAriaLabel = canvas.getAttribute('aria-label');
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
const gravityHud = document.querySelector('#gravity-hud');
const gravityStatus = document.querySelector('#gravity-status');
const gravityAbsorbed = document.querySelector('#gravity-absorbed');
const overlayTitle = document.querySelector('#overlay-title');
const overlayCopy = document.querySelector('#overlay-copy');
const overlayTag = document.querySelector('#overlay-tag');
const controlScheme = document.querySelector('#control-scheme');
const turnKeys = document.querySelector('#turn-keys');
const turnPointer = document.querySelector('#turn-pointer');
const controlNote = document.querySelector('#control-note');
const lowScoreMeme = document.querySelector('#low-score-meme');
const LOW_SCORE_THRESHOLD = 100;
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
let suspendedMission = null;
const held = new Set();
let accumulator = 0;
let previousTime = 0;
const actions = createActionLatch();
const rescueUI = createRescueUI({ canvas,
  send: action => { if (mode === 'playing' && state.rescue) actions.push(action); },
  restart: () => { if (state.rescue) start(); },
  exit: () => { missionPicker.value = 'first-flight'; missionPicker.dispatchEvent(new Event('change')); },
});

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
  const left = held.has('ArrowLeft') || held.has('KeyA');
  const right = held.has('ArrowRight') || held.has('KeyD');
  const up = held.has('ArrowUp') || held.has('KeyW');
  if (suspendedMission) {
    return { left, right, up, down: held.has('ArrowDown') || held.has('KeyS') };
  }
  return {
    left: !pointerAim && left,
    right: !pointerAim && right,
    pointer: pointerTarget(),
    thrust: up,
    fire: held.has('Space'),
    tow: held.has('KeyE'),
    dash: held.has('ShiftLeft') || held.has('ShiftRight'),
  };
}

function enemyAttack() {
  return settings.theme === 'voxel' ? 'атаку Стража' : 'атаку НЛО';
}

function updateHud() {
  rescueUI.update(state, mode);
  if (state.rescue) {
    score.textContent = state.score; lives.textContent = state.lives; fieldValue.textContent = '—';
    rallyHud.hidden = true; gravityHud.hidden = true; document.querySelector('#tow-hud').hidden = true;
    missionProgress.hidden = false; missionProgress.max = 4;
    missionProgress.value = state.rescue.beacons;
    objective.textContent = 'Верните корабль со страницы в игровое поле';
    objectiveProgress.textContent = 'Маяки: ' + Math.min(3, state.rescue.beacons) + ' / 3' + (state.rescue.beacons >= 3 ? ' · Шлюз готов' : '');
    return;
  }
  if (suspendedMission) {
    const remaining = state.settings.durationSeconds - state.elapsed;
    escapeCountdown.textContent = Math.ceil(remaining) + ' с';
    missionProgress.value = remaining;
    return;
  }
  score.textContent = state.score;
  lives.textContent = state.lives;
  const legacy = state.settings.mode === 'waves';
  const voxel = settings.theme === 'voxel';
  fieldLabel.textContent = legacy ? 'ВОЛНА' : voxel ? 'КУБЫ' : 'АСТЕРОИДЫ';
  fieldValue.textContent = legacy ? state.wave : state.asteroids.filter(rock => rock.x + RADII[rock.size] >= 0 && rock.x - RADII[rock.size] <= WORLD.width).length;
  missionProgress.hidden = legacy;
  rallyHud.hidden = !state.rally;
  gravityHud.hidden = !state.gravity;
  if (state.gravity) {
    const phase = gravityPhase(state.elapsed);
    const remaining = Math.ceil(GRAVITY.period - state.elapsed % GRAVITY.period);
    gravityHud.dataset.phase = phase;
    const gravityMessage = phase === 'surge' ? 'ВСПЛЕСК · ПРИТЯЖЕНИЕ ×1,8'
      : phase === 'warning' ? 'ВНИМАНИЕ · ВСПЛЕСК ЧЕРЕЗ ' + remaining + ' с'
      : 'ДО ВСПЛЕСКА · ' + remaining + ' с';
    if (gravityStatus.textContent !== gravityMessage) gravityStatus.textContent = gravityMessage;
    gravityAbsorbed.textContent = state.gravity.absorbed;
  }
  document.querySelector('#tow-hud').hidden = !state.tow;
  if (state.tow) {
    const cargo = state.tow.cargo.find(c => c.id === state.tow.tetherId);
    const cargoSpeed = cargo ? Math.hypot(cargo.vx, cargo.vy) : 0;
    document.querySelector('#tow-cargo-status').textContent = cargo
      ? 'На тросе: №' + cargo.label + ' · ' + cargoSpeed.toFixed(1).replace('.', ',') + ' px/с · ' + (cargoSpeed > TOW.deliverySpeed ? 'Слишком быстро' : 'Скорость для дока') + ' (≤ ' + TOW.deliverySpeed + ')'
      : 'Трос свободен · E, чтобы взять груз';
    document.querySelector('#tow-cargo-health').textContent = [1, 2, 3].map(label => {
      const c = state.tow.cargo.find(item => item.label === label);
      return '№' + label + ': ' + (c ? c.hp + '/3 HP' : 'доставлен');
    }).join(' · ');
    document.querySelector('#tow-message').textContent = state.tow.message;
  }
  if (state.tow) {
    objective.textContent = 'Доставьте 3 капсулы в док';
    objectiveProgress.textContent = 'Доставлено ' + state.tow.deliveredIds.length + ' / 3 · Осталось ' + Math.ceil(Math.max(0, state.settings.durationSeconds - state.elapsed)) + ' с';
    missionProgress.max = 3;
    missionProgress.value = state.tow.deliveredIds.length;
  } else if (state.rally) {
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
    const timeLeft = Math.ceil(Math.max(0, state.settings.durationSeconds - state.elapsed));
    const enemiesDestroyed = voxel ? 'Стражей сбито' : 'НЛО сбито';
    const survivalGoal = state.settings.ufoEnabled ? `Переживите ${enemyAttack()} · ` : 'Продержитесь ';
    objective.textContent = state.gravity ? 'Выживите у чёрной дыры · ' + state.settings.durationSeconds + ' с'
      : survivalGoal + state.settings.durationSeconds + ' секунд';
    objectiveProgress.textContent = `Осталось ${timeLeft} с` + (state.settings.ufoEnabled ? ` · ${enemiesDestroyed}: ${state.ufosDestroyed}` : '');
    missionProgress.max = state.settings.durationSeconds;
    missionProgress.value = state.elapsed;
  } else {
    objective.textContent = 'Продержитесь как можно дольше';
    objectiveProgress.textContent = 'Волна ' + state.wave;
  }
}

function showMissionResult(won) {
  lowScoreMeme.hidden = settings.id !== 'ai-exam' || won || state.score >= LOW_SCORE_THRESHOLD;
  status.textContent = won ? 'Миссия выполнена' : 'Полёт завершён';
  overlayTitle.textContent = state.tow ? (won ? 'Груз дома' : 'Эвакуация прервана') : state.rally ? (won ? 'Hi, Barbie! Ты дома.' : 'Вечеринка подождёт') : status.textContent;
  overlayTag.textContent = won ? 'ЦЕЛЬ ДОСТИГНУТА' : 'РАЗБОР ВЫЛЕТА';
  if (state.rescue) {
    overlayTitle.textContent = 'Вы спасли корабль. И вышли за рамки.';
    overlayCopy.textContent = 'Три маяка, один шлюз и целая страница приключения. Корабль снова дома. 300 очков!';
    startButton.textContent = 'Повторить миссию';
    return;
  }

  const result = state.settings.mode === 'survival' ? (state.settings.ufoEnabled ? `Вы пережили ${enemyAttack()}.` : 'Вы выдержали весь поток.') : 'Сектор очищен.';
  overlayCopy.textContent = state.tow
    ? (won ? 'Все три капсулы доставлены. '
      : state.tow.reason === 'timeout' ? 'Время вышло. Заходите в док на малой скорости и отпускайте груз. '
      : state.tow.reason === 'cargo-destroyed' ? 'Капсула уничтожена. Расчистите путь огнём и избегайте резких рывков. '
      : 'Корабль потерян. Берегите жизни: после удара трос отпускается. ') + 'Ваш результат: ' + state.score + ' очков.'
    : state.rally
    ? (won ? 'Приглашения собраны, шторм пройден, Дримхаус спасён от скуки. '
      : state.rally.reason === 'timeout' ? 'Время вышло: портал закрылся. Собирайте сердца — они дают щит и перезаряжают рывок. '
      : 'Щит закончился. Подбирайте сердца и используйте Shift, чтобы проскочить опасный участок. ') + 'Ваш результат: ' + state.score + ' очков.'
    : (won ? result + ' ' : '') + 'Ваш результат: ' + state.score + ' очков.';
  startButton.textContent = won ? 'Повторить миссию' : 'Начать заново';
}

function showResult() {
  mode = 'ended';
  held.clear();
  const won = state.status === 'won';
  overlayTag.textContent = won ? 'ЦЕЛЬ ДОСТИГНУТА' : 'РАЗБОР ВЫЛЕТА';
  if (suspendedMission) {
    status.textContent = won ? 'Победа' : 'Попадание';
    overlayTitle.textContent = won ? 'Вы ушли от погони!' : 'Корабль попал в астероид';
    overlayCopy.textContent = 'Вы продержались ' + state.elapsed.toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + ' с.';
    startButton.textContent = 'Ещё раз';
  } else {
    missionPicker.disabled = false;
    showMissionResult(won);
  }
  pauseButton.disabled = true;
  pauseButton.textContent = 'Пауза';
  overlay.hidden = false;
  startButton.focus();
}

function advance(controls = input(), dt = 1 / 60) {
  const pending = actions.take();
  state = stepGame(state, { ...controls, actions: pending.filter(action => action !== 'fire' && action !== 'dash'), fire: controls.fire || pending.includes('fire'), dash: controls.dash || pending.includes('dash') }, dt);
  updateHud();
  if (state.status !== 'playing' && mode === 'playing') {
    if (!suspendedMission) bestScore.textContent = highScores.record(settings.id, state.score);
    showResult();
  }
}

function startOiiaEffects() {
  if (!suspendedMission && (settings.theme === 'voxel' || settings.mode === 'beyond-frame')) return;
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
  if (!state.rescue && oiiaTrack.paused) {
    oiiaTrack.play().catch(error => console.warn('Не удалось запустить трек OIIA.', error));
  }
}

function start() {
  actions.clear();
  lowScoreMeme.hidden = true;

  startOiiaEffects();
  missionPicker.disabled = settings.mode !== 'beyond-frame';
  state = createGame(suspendedMission ? { mode: ESCAPE_MODE } : settings);
  setPaused(false);
  updateHud();
}

function setPaused(paused) {
  mode = paused ? 'paused' : 'playing';
  missionPicker.disabled = Boolean(suspendedMission) || !state.rescue;
  held.clear();
  accumulator = 0;
  previousTime = 0;
  overlay.hidden = true;
  pauseButton.disabled = false;
  pauseButton.textContent = paused ? 'Продолжить' : 'Пауза';
  status.textContent = paused ? 'Пауза' : suspendedMission ? 'Погоня идёт' : 'Полёт идёт';
  updateHud();
  if (document.hasFocus()) canvas.focus({ preventScroll: true });
}

function togglePause() {
  if (mode === 'playing' || mode === 'paused') setPaused(mode === 'playing');
}

function updateMissionBriefing() {
  const videoPanel = document.querySelector('.video-panel');
  const videoFrame = videoPanel.querySelector('iframe');
  const pageRescue = settings.mode === 'beyond-frame';
  videoPanel.hidden = pageRescue;
  if (pageRescue) videoFrame.removeAttribute('src');
  else if (!videoFrame.hasAttribute('src')) videoFrame.src = videoFrame.dataset.src;
  document.querySelector('#tow-control').hidden = Boolean(suspendedMission) || settings.mode !== 'space-tow';
  if (suspendedMission) document.querySelector('#tow-hud').hidden = true;
  document.documentElement.toggleAttribute('data-escape', Boolean(suspendedMission));
  switchButton.textContent = suspendedMission ? 'Вернуться к миссии' : 'Сыграть наоборот';
  canvas.setAttribute('aria-label', suspendedMission ? 'Игровое поле. Вы — астероид. Стрелки или WASD — движение.' : flightAriaLabel);
  if (suspendedMission) {
    document.documentElement.dataset.theme = 'classic';
    document.querySelector('#mission-title').textContent = 'За астероид';
    document.querySelector('#mission-description').textContent = 'Корабль целится в вашу текущую позицию. Когда он выстрелит, смените курс.';
    document.querySelector('#mission-difficulty').textContent = 'Уклонение · ' + ESCAPE_SECONDS + ' с';
    document.querySelector('#flight-label').textContent = 'ЗА АСТЕРОИД';
    document.querySelector('#dash-control').hidden = true;
    rallyHud.hidden = true;
    gravityHud.hidden = true;
    objective.textContent = 'Уклоняйтесь от выстрелов';
    objectiveProgress.textContent = 'До первого попадания';
    missionProgress.hidden = false;
    missionProgress.max = ESCAPE_SECONDS;
    return;
  }
  bestScore.textContent = highScores.get(settings.id);
  document.documentElement.dataset.theme = settings.theme;
  if (settings.theme === 'voxel' || settings.mode === 'beyond-frame') oiiaTrack.pause();
  document.querySelector('#mission-title').textContent = settings.title;
  document.querySelector('#mission-description').textContent = settings.description;
  document.querySelector('#mission-difficulty').textContent = settings.mode === 'dream-rally' ? '3 этапа · ' + settings.durationSeconds + ' с' : settings.mode === 'beyond-frame' ? 'Три маяка · вся страница' : settings.mode === 'space-tow' ? '3 капсулы · ' + settings.durationSeconds + ' с' : settings.mode === 'clear' ? 'Одна волна' : settings.mode === 'survival' ? 'Поток · ' + settings.durationSeconds + ' с' : 'Бесконечные волны';
  canvas.setAttribute('aria-label', settings.mode === 'beyond-frame'
    ? 'Миссия на странице. Tab — переход между маяками, Enter или пробел — действие.'
    : 'Игровое поле. Стрелки или WASD — движение, пробел — огонь.' + (settings.mode === 'space-tow' ? ' E — взять или отпустить трос.' : ''));

  document.querySelector('#dash-control').hidden = settings.mode !== 'dream-rally';
  overlayCopy.textContent = settings.gravityEnabled
    ? 'Выживите ' + settings.durationSeconds + ' с. Обходите ядро по касательной; кольцо предупредит об усилении притяжения.'
    : settings.description;
  document.querySelector('#flight-label').textContent = 'МИССИЯ / ' + settings.title.toUpperCase();
}

function showReady() {
  lowScoreMeme.hidden = true;
  mode = 'ready';
  held.clear();
  actions.clear();
  accumulator = 0;
  missionPicker.disabled = Boolean(suspendedMission);
  overlayTitle.textContent = suspendedMission ? 'Вы — астероид' : 'Готовы к вылету?';
  overlayTag.textContent = suspendedMission ? 'ПОГОНЯ' : 'ПРЕДПОЛЁТНЫЙ БРИФИНГ';
  overlayCopy.textContent = suspendedMission ? 'Уклоняйтесь от выстрелов ' + ESCAPE_SECONDS + ' секунд. Двигайтесь стрелками или WASD.' : settings.description;
  startButton.textContent = suspendedMission ? 'Начать' : 'Начать полёт';
  overlay.hidden = false;
  pauseButton.disabled = true;
  pauseButton.textContent = 'Пауза';
  status.textContent = 'Ожидание старта';
}

missionPicker.addEventListener('change', () => {
  settings = missions.find(mission => mission.id === missionPicker.value);
  state = createGame(settings);
  updateMissionBriefing();
  showReady();
  updateHud();
});
switchButton.addEventListener('click', () => {
  if (suspendedMission) {
    const previousMode = suspendedMission.mode;
    state = suspendedMission.state;
    suspendedMission = null;
    updateMissionBriefing();
    if (previousMode === 'ended') showResult();
    else if (previousMode === 'ready') showReady();
    else setPaused(true);
  } else {
    suspendedMission = { state, mode };
    state = createGame({ mode: ESCAPE_MODE });
    updateMissionBriefing();
    showReady();
  }
  updateHud();
  if (mode === 'ready') startButton.focus({ preventScroll: true });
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
const gameKeys = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'KeyA', 'KeyD', 'KeyW', 'Space', 'KeyE', 'ShiftLeft', 'ShiftRight']);
const escapeKeys = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space']);
window.addEventListener('keydown', event => {
  if (event.target.closest?.('button, select, input, textarea, a')) return;
  if (event.code === 'KeyP' && !event.repeat) {
    event.preventDefault();
    togglePause();
  } else if ((suspendedMission ? escapeKeys : gameKeys).has(event.code) && mode === 'playing') {
    event.preventDefault();
    // Ignore OS repeats after pause or mission changes.
    if (!event.repeat) {
      held.add(event.code);
      if (event.code === 'Space') actions.push('fire');
      if (event.code.startsWith('Shift')) actions.push('dash');
    }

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
  rescueUI.update(state, mode);
  render(state, mode === 'playing' && input().thrust, suspendedMission ? 'classic' : settings.theme);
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
