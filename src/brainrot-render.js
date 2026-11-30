import { WORLD, RADII } from './game/world.js';
import { DOOMSDAY } from './game/doomsday.js';

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function eyes(ctx, y, gap = 9) {
  for (const x of [-gap, gap]) {
    ellipse(ctx, x, y, 5, 6, '#fff9ec');
    ellipse(ctx, x + 1, y + 1, 2, 3, '#171a31');
  }
}

function shark(ctx) {
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(-18, -14); ctx.lineTo(-6, -40); ctx.lineTo(7, -17);
  ctx.moveTo(18, 0); ctx.lineTo(40, -18); ctx.lineTo(34, 5); ctx.lineTo(42, 18);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ellipse(ctx, -2, -4, 30, 23, '#54ccf7');
  ellipse(ctx, -8, 4, 23, 13, '#c9f5ff');
  eyes(ctx, -13, 10);
  ctx.fillStyle = '#20233d';
  ctx.beginPath(); ctx.moveTo(-22, 0); ctx.quadraticCurveTo(-6, 21, 12, 0); ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (let x = -18; x < 10; x += 7) {
    ctx.beginPath(); ctx.moveTo(x, 2); ctx.lineTo(x + 3, 8); ctx.lineTo(x + 6, 2); ctx.fill();
  }
  // Three outsized sneakers make the silhouette recognisable even in fragments.
  for (const x of [-22, -3, 17]) {
    ctx.fillStyle = '#2761ef';
    ctx.fillRect(x - 4, 16, 10, 12);
    ctx.strokeRect(x - 4, 16, 10, 12);
    ellipse(ctx, x, 30, 12, 7, '#377dff');
    ctx.fillStyle = '#f5f9ff'; ctx.fillRect(x - 10, 32, 21, 4);
    ctx.beginPath(); ctx.moveTo(x - 4, 26); ctx.lineTo(x + 3, 26); ctx.stroke();
  }
}

function cappuccino(ctx) {
  ctx.strokeStyle = '#d4a8ff';
  ctx.lineWidth = 3;
  for (const x of [-9, 8]) {
    ctx.beginPath(); ctx.moveTo(x, -28); ctx.bezierCurveTo(x - 7, -34, x + 6, -36, x, -41); ctx.stroke();
  }
  ctx.strokeStyle = '#29203f'; ctx.lineWidth = 2;
  ellipse(ctx, 23, -10, 12, 12, '#fff0df');
  ellipse(ctx, 24, -10, 6, 6, '#242142');
  ctx.fillStyle = '#fff1df';
  ctx.beginPath(); ctx.moveTo(-23, -22); ctx.lineTo(22, -22); ctx.lineTo(16, 13); ctx.quadraticCurveTo(0, 22, -17, 13); ctx.closePath(); ctx.fill(); ctx.stroke();
  ellipse(ctx, 0, -22, 23, 7, '#c78d59');
  ctx.strokeStyle = '#fff1df';
  ctx.beginPath(); ctx.moveTo(-11, -22); ctx.bezierCurveTo(-4, -30, 13, -23, 0, -18); ctx.stroke();
  ctx.strokeStyle = '#29203f';
  eyes(ctx, -7, 8);
  ctx.beginPath(); ctx.arc(0, 0, 7, 0.1, Math.PI - 0.1); ctx.stroke();
  ctx.fillStyle = '#ee91f6';
  ctx.beginPath(); ctx.moveTo(-14, 12); ctx.lineTo(-32, 27); ctx.quadraticCurveTo(0, 39, 32, 27); ctx.lineTo(14, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-8, 30); ctx.lineTo(-13, 39); ctx.moveTo(8, 30); ctx.lineTo(18, 36); ctx.stroke();
  ellipse(ctx, -15, 39, 8, 4, '#ffb3e9');
  ellipse(ctx, 21, 36, 8, 4, '#ffb3e9');
}

function tung(ctx) {
  ctx.fillStyle = '#bd8246';
  ctx.beginPath(); ctx.roundRect(-18, -35, 36, 61, 12); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#936033'; ctx.lineWidth = 1.4;
  for (const x of [-12, -5, 4, 12]) {
    ctx.beginPath(); ctx.moveTo(x, -29); ctx.bezierCurveTo(x + 7, -13, x - 6, 9, x, 21); ctx.stroke();
  }
  ctx.strokeStyle = '#29203f'; ctx.lineWidth = 2;
  eyes(ctx, -13, 8);
  ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI); ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-17, 6); ctx.lineTo(-28, 20); ctx.moveTo(17, 6); ctx.lineTo(29, 0);
  ctx.moveTo(-9, 25); ctx.lineTo(-12, 36); ctx.moveTo(9, 25); ctx.lineTo(12, 36); ctx.stroke();
  ellipse(ctx, -16, 37, 10, 5, '#d8a56a');
  ellipse(ctx, 16, 37, 10, 5, '#d8a56a');
  ctx.save(); ctx.translate(31, -7); ctx.rotate(-0.2);
  ctx.fillStyle = '#e2ae71'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-5, -25, 10, 47, 5); ctx.fill(); ctx.stroke(); ctx.restore();
}

export function drawBrainrot(ctx, rock, elapsed) {
  ctx.rotate(-rock.angle + Math.sin(elapsed * 1.6 + rock.id) * 0.16);
  ctx.scale(RADII[rock.size] / 44, RADII[rock.size] / 44);
  ctx.strokeStyle = '#191c35'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
  [shark, cappuccino, tung][rock.id % 3](ctx);
}

export function drawRobloxShip(ctx, thrust, elapsed) {
  ctx.strokeStyle = '#b8ff65'; ctx.fillStyle = '#6555e7'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(27, 0); ctx.lineTo(-22, -23); ctx.lineTo(-14, 0); ctx.lineTo(-22, 23); ctx.closePath(); ctx.fill(); ctx.stroke();
  if (thrust) {
    ctx.fillStyle = '#ff9c47';
    ctx.beginPath(); ctx.moveTo(-17, -7); ctx.lineTo(-34 - Math.sin(elapsed * 30) * 5, 0); ctx.lineTo(-17, 7); ctx.fill();
  }
  ctx.save(); ctx.rotate(Math.PI / 2);
  ctx.strokeStyle = '#332410'; ctx.fillStyle = '#ffdb59';
  ctx.beginPath(); ctx.roundRect(-13, -13, 26, 26, 5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#30200d';
  ctx.fillRect(-7, -5, 3, 5); ctx.fillRect(4, -5, 3, 5);
  ctx.lineWidth = 2.3;
  ctx.beginPath(); ctx.arc(0, 1, 7, 0.12, Math.PI - 0.12); ctx.stroke();
  ctx.restore();
}

export function drawDoomsday(ctx, state) {
  const finale = state.doomsday;
  const remaining = state.settings.durationSeconds - state.elapsed;
  if (finale.phase === 'countdown') {
    if (remaining > DOOMSDAY.dropSeconds) return;
    const progress = Math.max(0, Math.min(1, 1 - remaining / DOOMSDAY.dropSeconds));
    ctx.save();
    ctx.translate(DOOMSDAY.center.x, -90 + progress * (DOOMSDAY.center.y + 90));
    ctx.strokeStyle = '#fff3b9'; ctx.fillStyle = '#959d87'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-20, -35); ctx.lineTo(-36, -60); ctx.lineTo(36, -60); ctx.lineTo(20, -35); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-25, -45, 50, 112, 23); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f7d956'; ctx.fillRect(-24, 0, 48, 27);
    ctx.fillStyle = '#292c29'; ctx.font = 'bold 30px system-ui'; ctx.textAlign = 'center'; ctx.fillText('☢', 0, 25);
    ctx.fillStyle = '#fff3b9'; ctx.font = 'bold 13px system-ui'; ctx.fillText('ЦАРЬ-БОМБА', 0, -80);
    ctx.restore();
    ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#ffe181'; ctx.font = 'bold 22px system-ui';
    ctx.fillText('ЦАРЬ-БОМБА · ' + Math.max(1, Math.ceil(remaining)), WORLD.width / 2, 58); ctx.restore();
    return;
  }
  const t = finale.blastElapsed;
  const radius = DOOMSDAY.blastRadius * Math.min(1, t / DOOMSDAY.waveSeconds);
  ctx.save();
  const glow = ctx.createRadialGradient(DOOMSDAY.center.x, DOOMSDAY.center.y, 0, DOOMSDAY.center.x, DOOMSDAY.center.y, Math.max(1, radius));
  glow.addColorStop(0, '#fff4bb'); glow.addColorStop(0.25, '#ffb347d9'); glow.addColorStop(0.7, '#fa633859'); glow.addColorStop(1, '#fd8e3000');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.strokeStyle = '#ffe6a6'; ctx.lineWidth = 9 * Math.max(0.15, 1 - t / 3);
  ctx.beginPath(); ctx.arc(DOOMSDAY.center.x, DOOMSDAY.center.y, radius, 0, Math.PI * 2); ctx.stroke();
  // One smooth bloom and a mushroom cloud, without repeated flashing.
  const scale = Math.min(1, t / 1.5);
  ctx.translate(DOOMSDAY.center.x, DOOMSDAY.center.y + 100);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#ffdd9a'; ctx.lineWidth = 3;
  ctx.fillStyle = '#ed773ad9';
  ctx.beginPath(); ctx.moveTo(-46, 0); ctx.bezierCurveTo(-14, -50, -50, -85, -35, -132);
  ctx.lineTo(35, -132); ctx.bezierCurveTo(50, -85, 14, -50, 46, 0); ctx.fill();
  for (const [x, y, rx, ry] of [[-90, -140, 60, 43], [90, -140, 60, 43], [-48, -168, 67, 53], [48, -168, 67, 53], [0, -188, 71, 55]]) {
    ellipse(ctx, x, y, rx, ry, '#ffbd68');
  }
  ellipse(ctx, 0, 4, 115, 18, '#dc6d38');
  ctx.restore();
}
