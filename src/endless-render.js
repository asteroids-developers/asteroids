import { WORLD } from './game/world.js';

const TAU = Math.PI * 2;
function circle(ctx, x, y, r, fill, stroke, width = 1) {
  ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

export function drawEndlessField(ctx, state, reduced) {
  if (!state.endless) return;
  const e = state.endless, time = reduced ? 0 : state.elapsed;
  ctx.save();
  const nebula = ctx.createRadialGradient(480, 100, 0, 480, 200, 600);
  nebula.addColorStop(0, '#7850ce38'); nebula.addColorStop(0.5, '#163d6430'); nebula.addColorStop(1, '#080e1800');
  ctx.fillStyle = nebula; ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.translate(480, 130); ctx.rotate(time * 0.025);
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = '#9872ee12'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 0, 210 + i * 130, 100 + i * 80, i * 0.6, 0, TAU); ctx.stroke();
  }
  ctx.restore();
  const boss = e.boss;
  if (boss && ['arrival', 'boss'].includes(e.phase)) {
    ctx.save(); ctx.translate(boss.x, boss.y);
    const arrival = e.phase === 'arrival' ? Math.min(1, e.phaseTime / 1.6) : 1;
    ctx.scale(Math.max(0.05, arrival), Math.max(0.05, arrival));
    const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 150);
    glow.addColorStop(0, '#bb91ff70'); glow.addColorStop(0.5, '#7d4fff24'); glow.addColorStop(1, '#7d4fff00');
    ctx.fillStyle = glow; ctx.fillRect(-150, -150, 300, 300);
    // Orbiting broken halo and three armoured petals around a living reactor.
    ctx.save(); ctx.rotate(time * 0.35);
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6;
      ctx.strokeStyle = i % 2 ? '#b49aff88' : '#ffd29a99'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 76, a, a + 0.68); ctx.stroke();
      circle(ctx, Math.cos(a) * 76, Math.sin(a) * 76, 2, '#fff0d0');
    }
    ctx.restore();
    for (let i = 0; i < 6; i++) {
      ctx.save(); ctx.rotate(i * TAU / 6 + Math.PI / 6);
      const plate = ctx.createLinearGradient(20, 0, 70, 0);
      plate.addColorStop(0, '#3c3061'); plate.addColorStop(1, '#111d32');
      ctx.fillStyle = plate; ctx.strokeStyle = boss.hitFlash > 0 ? '#fff5db' : '#b59de3'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(28, -15); ctx.lineTo(51, -24); ctx.lineTo(66, -9);
      ctx.lineTo(58, 17); ctx.lineTo(33, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffc57a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(44, -11); ctx.lineTo(53, -7); ctx.lineTo(48, 6); ctx.stroke();
      ctx.restore();
    }
    circle(ctx, 0, 0, 30, '#121326', '#d7b4ff', 2);
    ctx.save(); ctx.rotate(-time * 0.65);
    ctx.strokeStyle = '#a38aff'; ctx.lineWidth = 2;
    ctx.strokeRect(-21, -21, 42, 42); ctx.restore();
    const core = ctx.createRadialGradient(-3, -4, 1, 0, 0, 23);
    core.addColorStop(0, '#fffbe5'); core.addColorStop(0.3, '#ffe4af'); core.addColorStop(0.7, '#ba8bff'); core.addColorStop(1, '#442477');
    circle(ctx, 0, 0, 17 + Math.sin(time * 4) * (reduced ? 0 : 2), core);
    if (boss.windup > 0) {
      const charge = 1 - boss.windup / 0.95;
      circle(ctx, 0, 0, 87, null, '#ffae8f', 2 + charge * 3);
      ctx.rotate(boss.aim);
      ctx.strokeStyle = '#ffb69499'; ctx.lineWidth = boss.attack === 'beam' ? 18 : 2;
      ctx.setLineDash([14, 10]);
      if (boss.attack === 'ring') circle(ctx, 0, 0, 100 + charge * 55, null, '#ffb69488', 2);
      else {
        const count = 3 + Math.min(4, Math.floor(state.wave / 3));
        const offsets = boss.attack === 'fan' ? Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * 0.19) : [0];
        for (const offset of offsets) {
          ctx.save(); ctx.rotate(offset); ctx.beginPath(); ctx.moveTo(65, 0); ctx.lineTo(1400, 0); ctx.stroke(); ctx.restore();
        }
      }
    }
    ctx.restore();
  }
  for (const beam of e.beams) {
    ctx.save(); ctx.translate(beam.x, beam.y); ctx.rotate(beam.angle);
    ctx.shadowColor = '#ff708c'; ctx.shadowBlur = reduced ? 0 : 24;
    ctx.strokeStyle = '#ff708c88'; ctx.lineWidth = 20;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(1400, 0); ctx.stroke();
    ctx.strokeStyle = '#fff0dc'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
  }
  for (const shot of e.projectiles) {
    ctx.save(); ctx.shadowColor = '#ff708c'; ctx.shadowBlur = reduced ? 0 : 15;
    ctx.strokeStyle = '#ff708c66'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(shot.x, shot.y); ctx.lineTo(shot.x - shot.vx * 0.07, shot.y - shot.vy * 0.07); ctx.stroke();
    circle(ctx, shot.x, shot.y, shot.radius, '#ff819d');
    circle(ctx, shot.x, shot.y, 2.5, '#fff0dc'); ctx.restore();
  }
  for (const fx of e.effects) {
    const p = fx.age / fx.duration, spread = reduced ? 0.35 : p;
    ctx.save(); ctx.globalAlpha = (1 - p) * 0.9;
    ctx.translate(fx.x, fx.y); ctx.strokeStyle = fx.color; ctx.fillStyle = fx.color;
    if (fx.kind === 'heal') {
      for (let i = 0; i < 10; i++) {
        const a = i * TAU / 10 + spread * 2, r = 24 + spread * 42;
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        ctx.fillRect(x - 5, y - 1.5, 10, 3); ctx.fillRect(x - 1.5, y - 5, 3, 10);
      }
      ctx.font = 'bold 18px system-ui'; ctx.textAlign = 'center'; ctx.fillText('+1 HP', 0, -40 - spread * 30);
    } else {
      const radius = fx.kind === 'death' ? 210 : fx.kind === 'arrival' ? 140 : fx.kind === 'muzzle' ? 18 : 70;
      circle(ctx, 0, 0, 8 + spread * radius, null, fx.color, fx.kind === 'death' ? 5 * (1 - p) : 2);
      if (fx.kind !== 'muzzle') {
        for (let i = 0; i < 24; i++) {
          const a = i * TAU / 24 + fx.id * 0.7, r = (0.4 + (i % 5) * 0.12) * radius * spread;
          ctx.save(); ctx.rotate(a); ctx.fillRect(r, -1, 4 + (1 - p) * 10, 2); ctx.restore();
        }
      }
    }
    ctx.restore();
  }
  if (e.phase === 'arrival' || e.phase === 'victory') {
    ctx.save(); ctx.textAlign = 'center';
    ctx.font = '600 12px ui-monospace, monospace'; ctx.fillStyle = '#b49aff';
    ctx.fillText(e.phase === 'arrival' ? 'ОБНАРУЖЕНА СИГНАТУРА' : '+2 ОЧКА НАВЫКОВ', 480, 292);
    ctx.font = '700 30px system-ui'; ctx.fillStyle = '#fff0dc';
    ctx.fillText(e.phase === 'arrival' ? 'СТРАЖ ПУСТОТЫ' : 'СТРАЖ ПОВЕРЖЕН', 480, 335);
    ctx.restore();
  }
}

export function drawEndlessAura(ctx, state, reduced) {
  const e = state.endless;
  if (!e) return;
  const t = reduced ? 0 : state.elapsed;
  if (e.skills.regen) {
    ctx.save(); ctx.rotate(-state.ship.angle);
    ctx.strokeStyle = '#79f3ba77'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const a = t * 1.1 + i * TAU / 3;
      ctx.beginPath(); ctx.arc(0, 0, 24, a, a + 0.4); ctx.stroke();
    }
    ctx.restore();
  }
  if (e.shieldTime > 0) {
    ctx.save(); ctx.rotate(t * 0.6);
    const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 40);
    glow.addColorStop(0, '#b49aff10'); glow.addColorStop(0.8, '#b49aff44'); glow.addColorStop(1, '#b49aff00');
    circle(ctx, 0, 0, 40, glow);
    ctx.strokeStyle = '#d9c8ff'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; const x = Math.cos(a) * 34, y = Math.sin(a) * 34; if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.closePath(); ctx.stroke();
    circle(ctx, 0, 0, 39, null, '#b49aff77'); ctx.restore();
  }
}

export function drawPlasma(ctx, shot, elapsed, reduced) {
  const r = shot.radius;
  ctx.save();
  ctx.shadowColor = '#ffc57a'; ctx.shadowBlur = reduced ? 0 : r * 2;
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  glow.addColorStop(0, '#fffbea'); glow.addColorStop(0.4, '#ffe7b6'); glow.addColorStop(1, '#f6a24c');
  circle(ctx, 0, 0, r, glow);
  ctx.rotate(reduced ? 0 : elapsed * 4);
  ctx.strokeStyle = '#ffe7b699'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(0, 0, r * 1.6, r * 0.6, 0, 0, TAU); ctx.stroke();
  ctx.restore();
}
