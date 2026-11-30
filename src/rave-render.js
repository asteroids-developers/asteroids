import { WORLD } from './game/world.js';
import { RAVE } from './game/rave.js';

const TAU = Math.PI * 2;

export function renderRaveBackdrop(ctx, state, reducedMotion) {
  const rave = state.rave;
  const beat = 1 - rave.phase;
  const pulse = reducedMotion ? 0.15 : beat;
  // A circular stage with a vinyl groove and a sequencer, rather than a star grid.
  ctx.save();
  ctx.translate(WORLD.width / 2, WORLD.height / 2);
  for (let ring = 1; ring <= 6; ring++) {
    ctx.strokeStyle = ring % 2 ? '#5b318755' : '#53d6d42b';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 80, ring * 100, ring * 38, 0, 0, TAU); ctx.stroke();
  }
  for (let spoke = 0; spoke < 24; spoke++) {
    const angle = spoke / 24 * TAU;
    ctx.strokeStyle = '#4f2d6555';
    ctx.beginPath(); ctx.moveTo(Math.cos(angle) * 110, 80 + Math.sin(angle) * 40);
    ctx.lineTo(Math.cos(angle) * 600, 80 + Math.sin(angle) * 230); ctx.stroke();
  }
  ctx.restore();
  ctx.font = '900 56px system-ui'; ctx.textAlign = 'center';
  ctx.fillStyle = '#a565d22b'; ctx.fillText('ПОСЛЕДНИЙ ДРОП', 480, 92);
  ctx.font = '12px system-ui'; ctx.fillStyle = '#c6a9dc';
  const chapter = state.elapsed < 16 ? 'РАЗОГРЕВ' : state.elapsed < 32 ? 'РАЗГОН' : 'ФИНАЛЬНЫЙ ДРОП';
  ctx.fillText(chapter + '  /  ' + Math.ceil(Math.max(0, state.settings.durationSeconds - state.elapsed)) + ' с', 480, 120);
  for (let bar = 0; bar < 32; bar++) {
    const height = 10 + (Math.sin(bar * 2.31 + rave.beat) + 1) * (14 + pulse * 24);
    ctx.fillStyle = bar % 3 ? '#ad61d688' : '#6ee7deaa';
    ctx.fillRect(24 + bar * 29, WORLD.height - 20 - height, 13, height);
  }
  for (const ring of rave.rings) {
    const warning = state.elapsed < ring.born + RAVE.warningSeconds;
    ctx.strokeStyle = warning ? '#ffd681' : '#f99bcd';
    ctx.fillStyle = '#ffd681'; ctx.lineWidth = warning ? 2 : RAVE.ringWidth;
    ctx.setLineDash(warning ? [5, 8] : []);
    ctx.globalAlpha = warning ? 0.9 : 0.5;
    ctx.beginPath(); ctx.arc(ring.x, ring.y, warning ? 35 : ring.radius, 0, TAU); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    if (warning) {
      const beats = Math.ceil((ring.born + RAVE.warningSeconds - state.elapsed) / RAVE.beatSeconds);
      ctx.font = 'bold 13px system-ui';
      ctx.fillText('БАС ЧЕРЕЗ ' + beats + (beats === 1 ? ' БИТ' : ' БИТА'), ring.x, ring.y - 50);
    }
  }
  // Notes approach a fixed playhead. Their position communicates timing even muted.
  const laneY = WORLD.height - 104;
  ctx.strokeStyle = '#9d77bf'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(250, laneY); ctx.lineTo(710, laneY); ctx.stroke();
  ctx.strokeStyle = '#f7e4ff'; ctx.lineWidth = 3;
  ctx.strokeRect(465, laneY - 16, 30, 32);
  for (let note = -3; note <= 3; note++) {
    const x = 480 + (note - rave.phase) * 96;
    if (x < 250 || x > 710) continue;
    ctx.fillStyle = note === 0 && rave.phase < 0.26 ? '#f8d89f' : '#c08af0';
    ctx.save(); ctx.translate(x, laneY); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-5, -5, 10, 10); ctx.restore();
  }
  ctx.textAlign = 'center'; ctx.font = 'bold 12px system-ui';
  ctx.fillStyle = '#ddc4ed'; ctx.fillText('ПРОБЕЛ В МОМЕНТ ПРОХОДА ЧЕРЕЗ РАМКУ', 480, laneY + 35);
  if (rave.feedbackRemaining > 0) {
    ctx.fillStyle = rave.feedback === 'В ритм!' ? '#f6d68e' : '#c8accf';
    ctx.font = 'bold 24px system-ui'; ctx.fillText(rave.feedback, 480, laneY - 40);
  }
  ctx.textAlign = 'start';
}

export function renderRaveShield(ctx, state) {
  if (state.rave.pulse <= 0 && state.rave.shields === 0) return;
  ctx.save(); ctx.translate(state.ship.x, state.ship.y);
  ctx.strokeStyle = state.rave.pulse > 0 ? '#f8d89f' : '#a2dedc'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, 28, 0, TAU); ctx.stroke();
  ctx.restore();
}
