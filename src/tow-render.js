import { WORLD } from './game/world.js';
import { TOW, towDelta } from './game/tow.js';

export function drawTowField(ctx, state) {
  if (!state.tow) return;
  const { tow } = state;
  ctx.save();
  ctx.translate(TOW.dock.x, TOW.dock.y);
  ctx.strokeStyle = '#eac276'; ctx.fillStyle = '#eac27612'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, TOW.dock.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.setLineDash([5, 6]);
  ctx.beginPath(); ctx.arc(0, 0, TOW.deliveryRadius, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]); ctx.textAlign = 'center'; ctx.fillStyle = '#f3d49a';
  ctx.font = 'bold 15px system-ui'; ctx.fillText('Док · ' + tow.deliveredIds.length + '/3', 0, -86);
  ctx.font = '12px system-ui'; ctx.fillText('Груз ≤ 80 px/с', 0, 94);
  ctx.restore();
  const attached = tow.cargo.find(c => c.id === tow.tetherId);
  for (const cargo of tow.cargo) {
    for (const dx of [-WORLD.width, 0, WORLD.width]) {
      for (const dy of [-WORLD.height, 0, WORLD.height]) {
        ctx.save(); ctx.translate(cargo.x + dx, cargo.y + dy);
        if (cargo === attached) {
          const delta = towDelta(cargo, state.ship);
          const taut = Math.hypot(delta.x, delta.y) > TOW.slack;
          ctx.strokeStyle = taut ? '#f3d49a' : '#a6bed1';
          ctx.lineWidth = taut ? 2.5 : 1.5;
          ctx.setLineDash(taut ? [] : [5, 5]);
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(delta.x, delta.y); ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.globalAlpha = cargo.invulnerable > 0 ? 0.65 : 1;
        ctx.fillStyle = '#263d52'; ctx.strokeStyle = cargo === attached ? '#f3d49a' : '#d8e6ef';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-16, -16, 32, 32, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f3f7fb'; ctx.font = 'bold 17px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(cargo.label, 0, 6);
        for (let hp = 0; hp < 3; hp++) {
          ctx.fillStyle = hp < cargo.hp ? '#f3d49a' : '#4e5964';
          ctx.fillRect(-16 + hp * 12, 22, 8, 4);
        }
        ctx.restore();
      }
    }
  }
}
