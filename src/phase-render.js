// Rendering only: layer symbols and line patterns remain readable without color.
export function drawPhaseField(ctx, state) {
  if (!state.phase) return;
  const { layer, cooldown } = state.phase;
  ctx.save();
  ctx.fillStyle = '#d8e8ff';
  ctx.font = '600 18px system-ui';
  ctx.fillText('Слой ' + (layer === 0 ? 'I' : 'II'), 24, 36);
  ctx.font = '13px system-ui';
  ctx.fillStyle = '#aabbd1';
  ctx.fillText('Сплошные — опасность. Пунктир — другой слой.', 24, 59);
  if (cooldown > 0.5) {
    ctx.strokeStyle = '#c5dbff';
    ctx.globalAlpha = (cooldown - 0.5) / 0.3;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(state.ship.x, state.ship.y, 30 + (0.8 - cooldown) * 900, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPhaseRock(ctx, state, rock, draw) {
  if (!state.phase) { draw(); return; }
  ctx.save();
  const ghost = rock.layer !== state.phase.layer;
  ctx.globalAlpha = ghost ? 0.35 : 1;
  ctx.setLineDash(ghost ? [3, 3] : []);
  draw(ghost);
  ctx.setLineDash([]);
  ctx.rotate(-rock.angle);
  ctx.font = 'bold 14px system-ui';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e3eeff';
  ctx.fillText(rock.layer === 0 ? 'I' : 'II', 0, -22);
  ctx.restore();
}
