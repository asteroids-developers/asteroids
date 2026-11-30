import { SKILLS, MAX_HP, REGEN_INTERVAL, learnSkill, nextEndlessWave } from './game/endless.js';
import './endless.css';

export function createEndlessUI({ getState, getMode, setState, setPaused }) {
  const hud = document.querySelector('#endless-hud');
  const button = document.querySelector('#skill-tree-button');
  const dialog = document.querySelector('#skill-tree');
  const branches = dialog.querySelector('.skill-branches');
  const points = dialog.querySelector('#skill-points');
  const description = dialog.querySelector('#skill-description');
  const continueButton = dialog.querySelector('#skill-continue');
  let resume = false;
  let sessionOpen = false;
  for (const [key, skill] of Object.entries(SKILLS)) {
    const branch = document.createElement('section');
    branch.className = 'skill-branch'; branch.style.setProperty('--skill-color', skill.color);
    const title = document.createElement('h3'); title.textContent = skill.icon + ' ' + skill.title;
    branch.append(title);
    skill.ranks.forEach((text, index) => {
      const node = document.createElement('button');
      node.type = 'button'; node.className = 'skill-node';
      node.dataset.skill = key; node.dataset.rank = index + 1;
      const level = document.createElement('span'); level.className = 'skill-node-level'; level.textContent = ['I', 'II', 'III'][index];
      const label = document.createElement('strong'); label.textContent = text;
      const cost = document.createElement('small'); cost.textContent = '1 очко навыков';
      node.append(level, label, cost);
      node.addEventListener('click', () => {
        const previous = getState(), next = learnSkill(previous, key, index + 1);
        if (next !== previous) {
          setState(next); node.classList.remove('skill-learned'); void node.offsetWidth; node.classList.add('skill-learned');
        }
        update();
      });
      branch.append(node);
    });
    branches.append(branch);
  }
  function open() {
    if (!getState().endless || dialog.open) return;
    resume = getMode() === 'playing';
    if (resume) setPaused(true);
    update(); sessionOpen = true; dialog.showModal();
  }
  function close() {
    if (!sessionOpen) return;
    sessionOpen = false;
    dialog.close();
    const state = getState();
    if (state.endless?.phase === 'upgrade') setState(nextEndlessWave(state));
    if (resume && getState().status === 'playing') setPaused(false);
    resume = false; update();
  }
  dialog.addEventListener('close', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  continueButton.addEventListener('click', close);
  button.addEventListener('click', open);
  function update() {
    const state = getState(), e = state.endless;
    hud.hidden = !e; button.hidden = !e;
    if (!e) return;
    const mode = getMode();
    const active = state.status === 'playing' && mode !== 'ready';
    button.textContent = 'Навыки · ' + e.points + ' · T';
    document.querySelector('#endless-wave').textContent = String(state.wave).padStart(2, '0');
    document.querySelector('#endless-health').textContent = Math.max(0, state.ship.health) + ' / ' + MAX_HP;
    const hpBar = document.querySelector('#endless-health-bar'); hpBar.value = Math.max(0, state.ship.health);
    hpBar.dataset.low = state.ship.health <= 1;
    document.querySelector('#endless-regen').textContent = e.skills.regen
      ? '+1 HP через ' + Math.ceil(Math.max(0, REGEN_INTERVAL[e.skills.regen] - e.regenClock)) + ' с' : 'Изучите «Живой металл»';
    document.querySelector('#endless-shield').textContent = !e.skills.shield ? 'Изучите фазовую броню'
      : e.shieldTime > 0 ? 'НЕУЯЗВИМОСТЬ · ' + e.shieldTime.toFixed(1) + ' с'
      : e.shieldCooldown > 0 ? 'Щит через ' + Math.ceil(e.shieldCooldown) + ' с' : 'SHIFT · ЩИТ ГОТОВ';
    const bossBar = document.querySelector('#endless-boss'); bossBar.hidden = !['boss', 'arrival'].includes(e.phase);
    if (e.boss) {
      const bar = document.querySelector('#boss-health'); bar.max = e.boss.maxHp; bar.value = e.boss.hp;
      document.querySelector('#boss-health-value').textContent = e.boss.hp + ' / ' + e.boss.maxHp;
      document.querySelector('#boss-attack').textContent = e.phase === 'arrival' ? 'ПРИБЛИЖАЕТСЯ'
        : e.boss.windup > 0 ? ({ fan: 'УКЛОНЯЙТЕСЬ ОТ ЗАЛПА', ring: 'КРУГОВАЯ АТАКА', beam: 'ОТОЙДИТЕ ОТ ЛИНИИ ЛУЧА' })[e.boss.attack] : 'СТРАЖ ПУСТОТЫ';
    }
    points.textContent = e.points;
    description.textContent = e.phase === 'upgrade' ? 'Страж повержен. Получено 2 очка. Усильте корабль перед следующей волной.'
      : 'Три ветки, три ранга. Каждый узел стоит 1 очко и требует предыдущий ранг. Во время выбора бой остановлен.';
    continueButton.textContent = e.phase === 'upgrade' ? 'Начать волну ' + (state.wave + 1) : resume ? 'В бой' : 'Вернуться';
    for (const node of dialog.querySelectorAll('[data-skill]')) {
      const rank = Number(node.dataset.rank), learned = e.skills[node.dataset.skill] >= rank;
      node.disabled = !active || learned || !e.points || rank !== e.skills[node.dataset.skill] + 1;
      node.dataset.learned = learned; node.setAttribute('aria-label', SKILLS[node.dataset.skill].title + ', ранг ' + rank + (learned ? ', изучено' : ', ' + SKILLS[node.dataset.skill].ranks[rank - 1]));
      node.querySelector('small').textContent = learned ? '✓ Изучено' : rank > e.skills[node.dataset.skill] + 1 ? 'Нужен предыдущий ранг' : '1 очко навыков';
    }
    if (e.phase === 'upgrade' && mode === 'playing' && !dialog.open) open();
  }
  return { update, open, isOpen: () => dialog.open };
}
