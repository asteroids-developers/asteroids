import './desktop.css';
import { DESKTOP } from './game/desktop.js';

export function createDesktopUi() {
  const hud = document.createElement('div');
  hud.id = 'desktop-hud';
  hud.hidden = true;
  hud.innerHTML = '<strong data-desktop="phase"></strong><span data-desktop="shortcut"></span><span data-desktop="notice"></span>';
  document.querySelector('#rally-hud').before(hud);
  const control = document.createElement('div');
  control.className = 'control-row';
  control.id = 'desktop-control';
  control.hidden = true;
  control.innerHTML = '<span>Закрыть окна рядом</span><kbd class="wide">Shift</kbd>';
  document.querySelector('#dash-control').after(control);
  return {
    briefing(settings) { control.hidden = settings.mode !== 'desktop-chaos'; },
    update(state) {
      hud.hidden = !state.desktop;
      if (!state.desktop) {
        delete document.documentElement.dataset.desktopState;
        return;
      }
      document.documentElement.dataset.desktopState = state.status;
      const desktop = state.desktop;
      document.querySelector('#field-label').textContent = desktop.phase === 'windows' ? 'ОКНА' : 'ЗАЩИТА';
      document.querySelector('[data-testid="field-value"]').textContent = desktop.boss ? desktop.boss.health : state.asteroids.length;
      hud.querySelector('[data-desktop="phase"]').textContent = desktop.phase === 'windows' ? 'Рабочий стол' : 'Диспетчер задач';
      hud.querySelector('[data-desktop="shortcut"]').textContent = desktop.shortcutCooldown > 0
        ? 'Shift: ' + desktop.shortcutCooldown.toFixed(1) + ' с' : 'Shift: принудительно закрыть';
      hud.querySelector('[data-desktop="notice"]').textContent = desktop.notice;
      document.querySelector('[data-testid="objective"]').textContent = desktop.phase === 'windows'
        ? 'Закройте 12 окон · цельтесь в ×' : 'Завершите asteroids.exe · цельтесь в кнопку';
      document.querySelector('[data-testid="objective-progress"]').textContent = (desktop.phase === 'windows'
        ? Math.min(desktop.closed, DESKTOP.windowsRequired) + ' / 12' : 'Процесс: ' + desktop.boss.health + ' / 6')
        + ' · ' + Math.ceil(Math.max(0, state.settings.durationSeconds - state.elapsed)) + ' с';
      const progress = document.querySelector('#mission-progress');
      progress.max = DESKTOP.windowsRequired + DESKTOP.bossHealth;
      progress.value = Math.min(desktop.closed, DESKTOP.windowsRequired) + (desktop.boss ? DESKTOP.bossHealth - desktop.boss.health : 0);
    },
    finish(state) {
      if (!state.desktop) return;
      const won = state.status === 'won';
      document.querySelector('#overlay-title').textContent = won ? 'Теперь можно выключить космос' : 'Космос столкнулся с проблемой';
      document.querySelector('#overlay-tag').textContent = won ? 'Процесс успешно завершён' : 'ORBIT_OS_STOP_ERROR';
      document.querySelector('#overlay-copy').textContent = (won
        ? 'Окна закрыты, Диспетчер задач побеждён. Рабочий стол снова ваш. '
        : state.desktop.reason === 'timeout' ? 'Время на перезагрузку вышло. Попадания в × закрывают окна сразу. '
          : 'Слишком много столкновений. Shift закрывает ближайшие окна и даёт короткую защиту. ')
        + 'Ваш результат: ' + state.score + ' очков.';
    },
  };
}
