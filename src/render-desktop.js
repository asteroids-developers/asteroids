import { WORLD } from './game/world.js';
import { DESKTOP, bossButton } from './game/desktop.js';

const FILENAMES = ['cosmos.exe', 'update_final.exe', 'ещё_одно_окно', 'orbit.dll', 'безымянный.txt', 'не_закрывай.exe'];

function bevel(ctx, x, y, width, height, inset = false) {
  ctx.fillStyle = '#d7d4cd'; ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = inset ? '#565961' : '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y + height); ctx.lineTo(x, y); ctx.lineTo(x + width, y); ctx.stroke();
  ctx.strokeStyle = inset ? '#ffffff' : '#565961';
  ctx.beginPath(); ctx.moveTo(x + width, y); ctx.lineTo(x + width, y + height); ctx.lineTo(x, y + height); ctx.stroke();
}

function windowFrame(ctx, x, y, width, height, title, active = false) {
  bevel(ctx, x, y, width, height);
  ctx.fillStyle = active ? '#9d283f' : '#243d8c'; ctx.fillRect(x + 4, y + 4, width - 8, 19);
  ctx.font = 'bold 11px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
  ctx.fillText(title, x + 8, y + 18, width - 35);
  bevel(ctx, x + width - 23, y + 6, 16, 15);
  ctx.fillStyle = '#222631'; ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center';
  ctx.fillText('×', x + width - 15, y + 18);
}

function wrapped(ctx, body, draw) {
  for (const dx of [-WORLD.width, 0, WORLD.width]) {
    for (const dy of [-WORLD.height, 0, WORLD.height]) {
      ctx.save(); ctx.translate(body.x + dx, body.y + dy); draw(); ctx.restore();
    }
  }
}

export function renderDesktop(ctx, state, thrust) {
  const desktop = state.desktop;
  ctx.fillStyle = '#086d75'; ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  // A desktop wallpaper, rather than a second layer of game controls.
  ctx.fillStyle = '#82c6c14d';
  for (let i = 0; i < 80; i++) ctx.fillRect((i * 137) % WORLD.width, (i * 97) % WORLD.height, 2, 2);
  ctx.strokeStyle = '#8ccfc533'; ctx.lineWidth = 1;
  for (let radius = 80; radius < 380; radius += 65) {
    ctx.beginPath(); ctx.ellipse(560, 340, radius, radius * 0.35, -0.4, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#c5eeeb33'; ctx.font = 'bold 82px monospace'; ctx.textAlign = 'center'; ctx.fillText('OrbitOS', 550, 355);
  ctx.font = '16px monospace'; ctx.fillText('95 · personal space computer', 550, 386);
  const icons = ['Мой космос', 'Корзина', 'README.txt'];
  for (let i = 0; i < icons.length; i++) {
    const y = 57 + i * 83;
    ctx.fillStyle = i === 1 ? '#c1cbd0' : '#f7d76f'; ctx.fillRect(28, y, 32, 26);
    ctx.fillStyle = i === 1 ? '#dce6e9' : '#fff1a9'; ctx.fillRect(28, y - 5, 18, 8);
    ctx.fillStyle = '#e4f9f6'; ctx.font = '11px monospace'; ctx.textAlign = 'center'; ctx.fillText(icons[i], 44, y + 43);
  }
  // The full canvas remains playable: desktop chrome sits behind game objects.
  bevel(ctx, 0, WORLD.height - 28, WORLD.width, 28);
  bevel(ctx, 5, WORLD.height - 23, 78, 18);
  ctx.fillStyle = '#232c42'; ctx.textAlign = 'left'; ctx.font = 'bold 12px monospace'; ctx.fillText('↗ Пуск', 14, WORLD.height - 10);
  ctx.font = '11px monospace'; ctx.fillText(desktop.phase === 'windows' ? 'Закрыто окон: ' + desktop.closed + ' / 12' : 'Диспетчер задач [не отвечает]', 103, WORLD.height - 10);
  ctx.textAlign = 'right'; ctx.fillText(Math.ceil(Math.max(0, state.settings.durationSeconds - state.elapsed)) + ' с', WORLD.width - 12, WORLD.height - 10);
  for (const rock of state.asteroids) wrapped(ctx, rock, () => {
    const x = -DESKTOP.windowWidth / 2, y = -DESKTOP.windowHeight / 2;
    windowFrame(ctx, x, y, DESKTOP.windowWidth, DESKTOP.windowHeight, FILENAMES[rock.id % FILENAMES.length]);
    ctx.fillStyle = '#c84a45'; ctx.font = 'bold 22px monospace'; ctx.textAlign = 'left'; ctx.fillText('!', x + 12, y + 49);
    ctx.fillStyle = '#262c3b'; ctx.font = '10px monospace'; ctx.fillText('Не отвечает', x + 29, y + 42);
    ctx.fillText('●'.repeat(3 - (rock.desktopHits || 0)), x + 30, y + 58);
  });
  if (desktop.boss) {
    const boss = desktop.boss, x = boss.x - 180, y = boss.y - 70;
    windowFrame(ctx, x, y, 360, 140, 'Диспетчер задач — FINAL_final.exe', true);
    ctx.fillStyle = '#1e293b'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
    ctx.fillText('Процесс              ЦП         Память', x + 14, y + 42);
    ctx.fillStyle = '#fff'; ctx.fillRect(x + 12, y + 49, 336, 33);
    ctx.fillStyle = '#9d283f'; ctx.fillText('asteroids.exe        100%       ∞ МБ', x + 16, y + 69);
    ctx.fillStyle = '#1e293b'; ctx.fillText('Осталось: ' + boss.health + ' / 6', x + 15, y + 118);
    const button = bossButton(boss);
    bevel(ctx, button.x - button.width / 2, button.y - button.height / 2, button.width, button.height, Boolean(desktop.beam));
    ctx.fillStyle = desktop.beam ? '#777b82' : '#9d283f'; ctx.textAlign = 'center'; ctx.font = 'bold 13px monospace';
    ctx.fillText(desktop.beam ? 'Занят…' : 'Завершить', button.x, button.y + 4);
    if (!desktop.beam) {
      ctx.strokeStyle = '#b9233e'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
      ctx.strokeRect(button.x - button.width / 2 + 4, button.y - button.height / 2 + 4, button.width - 8, button.height - 8); ctx.setLineDash([]);
    }
  }
  if (desktop.beam) {
    const beam = desktop.beam, active = beam.age >= 0;
    ctx.fillStyle = active ? '#ff386dcc' : '#ffb2c138'; ctx.fillRect(beam.x - 32, 0, 64, WORLD.height);
    ctx.strokeStyle = active ? '#fff1f4' : '#ffcedb'; ctx.lineWidth = active ? 3 : 1;
    ctx.setLineDash(active ? [] : [8, 7]); ctx.strokeRect(beam.x - 32, 0, 64, WORLD.height); ctx.setLineDash([]);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = 'bold 11px monospace';
    ctx.fillText(active ? 'УДАЛЕНИЕ' : 'СКАНИРОВАНИЕ', Math.max(65, Math.min(WORLD.width - 65, beam.x)), WORLD.height - 45);
  }
  ctx.fillStyle = '#fff6a4';
  for (const shot of state.bullets) wrapped(ctx, shot, () => { ctx.fillRect(-3, -3, 6, 6); });
  if (desktop.flash > 0) {
    wrapped(ctx, state.ship, () => {
      ctx.strokeStyle = '#fff5a8'; ctx.lineWidth = 3; ctx.globalAlpha = desktop.flash * 2;
      ctx.beginPath(); ctx.arc(0, 0, DESKTOP.shortcutRadius * (1 - desktop.flash), 0, Math.PI * 2); ctx.stroke();
    });
  }
  if (state.status !== 'gameover' && !(state.ship.invulnerable > 0 && Math.floor(state.elapsed * 10) % 2 === 0)) {
    wrapped(ctx, state.ship, () => {
      ctx.rotate(state.ship.angle + Math.PI / 2);
      if (thrust) { ctx.fillStyle = '#ffe48a'; ctx.fillRect(-3, 17, 6, 14 + Math.sin(state.elapsed * 40) * 5); }
      // The ship is an operating-system cursor, aimed along the same firing axis.
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#152644'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -19); ctx.lineTo(13, 11); ctx.lineTo(3, 7); ctx.lineTo(-5, 16); ctx.lineTo(-8, 12); ctx.lineTo(-1, 3); ctx.lineTo(-12, 3); ctx.closePath(); ctx.fill(); ctx.stroke();
    });
  }
}
