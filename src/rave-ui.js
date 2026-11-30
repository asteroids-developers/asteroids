import { RAVE } from './game/rave.js';
import { createRaveAudio } from './rave-audio.js';
import './rave.css';

export function createRaveUi(canvas) {
  const audio = createRaveAudio();
  const hud = document.createElement('section');
  hud.id = 'rave-hud';
  hud.className = 'rave-hud';
  hud.hidden = true;
  hud.setAttribute('aria-label', 'Ритм и заряд');
  hud.innerHTML = '<div class="rave-beat"><span id="rave-beat-light" aria-hidden="true">♪</span><div><strong>120 BPM</strong><small>Пробел в бит</small></div></div>'
    + '<div class="rave-charge"><span>Заряд · промах −2 <b id="rave-sync">0 / 16</b></span><div class="rave-charge-track"><i id="rave-charge-fill"></i></div></div>'
    + '<div class="rave-combo"><span>Комбо</span><strong id="rave-combo">×0</strong><small id="rave-shields">Щит: 0</small></div>'
    + '<button id="rave-sound" class="button quiet" aria-pressed="false">Звук включён</button>';
  document.querySelector('.flight-footer').before(hud);
  const beatLight = hud.querySelector('#rave-beat-light');
  const sync = hud.querySelector('#rave-sync');
  const fill = hud.querySelector('#rave-charge-fill');
  const combo = hud.querySelector('#rave-combo');
  const shields = hud.querySelector('#rave-shields');
  const sound = hud.querySelector('#rave-sound');
  let playing = false;
  sound.addEventListener('click', () => {
    const muted = audio.toggleMuted();
    sound.setAttribute('aria-pressed', String(muted));
    sound.textContent = muted ? 'Звук выключен' : 'Звук включён';
    if (playing) canvas.focus();
  });
  return {
    audio,
    setPlaying(value) { playing = value; audio.setPlaying(value); },
    start() { playing = true; audio.start(); },
    update(state) {
      hud.hidden = !state.rave;
      if (!state.rave) return;
      sync.textContent = state.rave.sync + ' / ' + RAVE.syncRequired;
      fill.style.width = Math.min(100, state.rave.sync / RAVE.syncRequired * 100) + '%';
      combo.textContent = '×' + state.rave.combo;
      shields.textContent = 'Щит: ' + state.rave.shields;
      beatLight.style.setProperty('--beat', String(1 - state.rave.phase));
      if (!audio.getState().available) {
        sound.disabled = true;
        sound.textContent = 'Световой ритм';
      }
      if (playing) audio.update(state);
    },
  };
}
