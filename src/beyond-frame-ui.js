const lines = [
  'Я снаружи! Передайте мой позывной из брифинга.',
  'Слышу вас. Включите тягу маяка в управлении.',
  'Есть энергия! Зафиксируйте координаты в телеметрии.',
  'Три маяка горят. Откройте шлюз под полем!',
];
export function createRescueUI({ canvas, send, restart, exit }) {
  const ship = document.createElement('div');
  ship.id = 'page-ship';
  ship.hidden = true;
  ship.setAttribute('aria-hidden', 'true');
  ship.innerHTML = '<svg viewBox="0 0 60 60"><path d="M30 4 52 49 30 39 8 49Z" fill="#163c33" stroke="#b6ffdb" stroke-width="3"/><circle cx="30" cy="27" r="5" fill="#ffce80"/></svg>';
  const radio = document.createElement('section');
  radio.className = 'rescue-radio';
  radio.hidden = true;
  radio.innerHTML = '<div id="rescue-dock" aria-hidden="true"></div><strong>Корабль за рамкой</strong><p id="rescue-speech" role="status" aria-live="polite"></p><p>Три маяка на самой странице. Tab — переход, Enter или пробел — действие.</p><div class="rescue-actions"><button class="button quiet" id="rescue-restart">Начать заново</button><button class="button quiet" id="rescue-exit">Выйти из миссии</button></div>';
  document.querySelector('.objective-strip').before(radio);
  radio.querySelector('#rescue-restart').addEventListener('click', restart);
  radio.querySelector('#rescue-exit').addEventListener('click', exit);
  const definitions = [
    ['.briefing', 'signal', '1 · Передать позывной', 'Связь установлена'],
    ['.controls', 'power', '2 · Включить тягу маяка', 'Маяк запитан'],
    ['.telemetry', 'coordinates', '3 · Зафиксировать координаты', 'Координаты записаны'],
    ['.flight-footer', 'airlock', 'Открыть шлюз', 'Шлюз открыт'],
  ];
  const buttons = definitions.map(([target, action, label]) => {
    const button = document.createElement('button');
    button.className = 'button rescue-beacon';
    button.textContent = label;
    button.hidden = true;
    button.dataset.rescueAction = action;
    button.addEventListener('click', () => send(action));
    document.querySelector(target).append(button);
    return button;
  });
  let previous = '';
  let previousControls = null;
  return {
    update(state, mode) {
      const rescue = state.rescue;
      const active = Boolean(rescue) && mode !== 'ready';
      const flying = active && rescue.phase !== 'home';
      const controls = active ? `${mode}:${rescue.phase}:${rescue.beacons}` : 'inactive';
      if (controls !== previousControls) {
        document.documentElement.toggleAttribute('data-rescue', active);
        radio.hidden = !active;
        ship.hidden = !flying;
        if (flying && !ship.isConnected) document.body.append(ship);
        if (!flying) ship.remove();
        const focusedAction = buttons.indexOf(document.activeElement);
        for (let i = 0; i < buttons.length; i++) {
          buttons[i].hidden = !active || rescue.phase === 'home';
          buttons[i].disabled = !active || mode !== 'playing' || rescue.phase !== 'beacons' || rescue.beacons !== i;
          const label = rescue && rescue.beacons > i ? '✓ ' + definitions[i][3] : definitions[i][2];
          if (buttons[i].textContent !== label) buttons[i].textContent = label;
        }
        // Disabling a completed button must not strand keyboard focus or send
        // Tab out to browser chrome (which pauses the game on blur).
        if (active && mode === 'playing' && focusedAction >= 0 && rescue.beacons > focusedAction) {
          if (rescue.phase === 'beacons') buttons[rescue.beacons].focus();
          else canvas.focus({ preventScroll: true });
        }
        previousControls = controls;
      }
      if (!active) { previous = ''; return; }
      const message = mode === 'paused' ? 'Пауза. Я подожду здесь. Нажмите «Продолжить» под полем.'
        : rescue.phase === 'depart' ? 'Эй! Кажется, я вылетел за край игры…'
        : rescue.phase === 'return' ? 'Вижу дом. Возвращаюсь!'
        : rescue.phase === 'home' ? 'Я дома. Спасибо, капитан страницы!' : lines[rescue.beacons];
      if (message !== previous) { radio.querySelector('#rescue-speech').textContent = message; previous = message; }
      if (!flying) return;
      const field = canvas.getBoundingClientRect();
      const dock = radio.querySelector('#rescue-dock').getBoundingClientRect();
      const from = { x: field.left + field.width / 2, y: field.top + field.height / 2 };
      const to = { x: dock.left + dock.width / 2, y: dock.top + dock.height / 2 };
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const t = rescue.phase === 'depart' ? (reduced ? 1 : rescue.travel)
        : rescue.phase === 'return' ? (reduced ? 0 : 1 - rescue.travel) : 1;
      // Document coordinates track scroll and resize; the dock reserves clear space.
      const x = Math.max(30, Math.min(document.documentElement.clientWidth - 30, from.x + (to.x - from.x) * t));
      const y = from.y + (to.y - from.y) * t;
      ship.style.left = `${x + window.scrollX - 24}px`;
      ship.style.top = `${y + window.scrollY - 24}px`;
    },
  };
}
