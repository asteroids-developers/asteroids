import { WORLD } from './game/world.js';

const TERRAIN = [2, 3, 3, 2, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 2, 1, 2, 3];

function polygon(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fill();
}

export function drawVoxelField(ctx) {
  ctx.fillStyle = '#101d1d';
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.fillStyle = '#20332d';
  for (let x = 0; x < WORLD.width; x += 48) ctx.fillRect(x, 0, 1, WORLD.height);
  for (let y = 16; y < WORLD.height; y += 48) ctx.fillRect(0, y, WORLD.width, 1);

  // A stepped sun and cliff silhouettes sit well below the contrast of moving bodies.
  ctx.fillStyle = '#354039';
  ctx.fillRect(782, 48, 56, 64);
  ctx.fillRect(774, 56, 72, 48);
  ctx.fillRect(790, 40, 40, 80);
  ctx.fillStyle = '#2b3a33';
  ctx.fillRect(770, 88, 80, 8);
  ctx.fillRect(782, 104, 56, 8);

  for (let index = 0; index < 52; index++) {
    const x = (index * 157 + 35) % WORLD.width;
    const y = (index * 83 + 91) % WORLD.height;
    const size = index % 6 === 0 ? 3 : 1;
    ctx.fillStyle = size === 3 ? '#4e6956' : '#344940';
    ctx.fillRect(x, y, size, size);
  }

  for (const [index, height] of TERRAIN.entries()) {
    const x = index * 48;
    const y = WORLD.height - height * 24;
    if (height === 0) continue;
    ctx.fillStyle = '#182a24';
    ctx.fillRect(x, y, 48, height * 24);
    ctx.fillStyle = '#2a4133';
    ctx.fillRect(x, y, 48, 4);
    ctx.fillStyle = '#22362c';
    ctx.fillRect(x + 4, y + 12, 24, 5);
    ctx.fillRect(x + 30, y + 36, 16, 5);
  }
}

export function drawVoxelAsteroid(ctx, radius, hasSeam) {
  ctx.scale(radius / 23, radius / 23);
  polygon(ctx, '#101c19', [[-22, -10], [0, -22], [22, -10], [22, 11], [0, 23], [-22, 11]]);
  polygon(ctx, '#94bb72', [[-20, -10], [0, -20], [20, -10], [0, 0]]);
  polygon(ctx, '#4e7954', [[-20, -10], [0, 0], [0, 21], [-20, 10]]);
  polygon(ctx, '#315843', [[0, 0], [20, -10], [20, 10], [0, 21]]);
  polygon(ctx, '#c7d9a3', [[-14, -10], [-8, -13], [-3, -10], [-9, -7]]);
  polygon(ctx, '#65936a', [[2, -13], [8, -16], [13, -13], [7, -10]]);
  polygon(ctx, '#7bd5ab', [[-15, -2], [-10, 0], [-10, 5], [-15, 3]]);
  polygon(ctx, '#559f7d', [[9, 4], [15, 1], [15, 6], [9, 9]]);

  if (hasSeam) {
    // Keep the crack within the hit band around the cube's local x axis.
    ctx.strokeStyle = '#dbeaa8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-20, 0); ctx.lineTo(-9, 0); ctx.lineTo(-6, -2);
    ctx.lineTo(3, 2); ctx.lineTo(7, 0); ctx.lineTo(20, 0);
    ctx.stroke();
  }
}

export function drawVoxelSentinel(ctx, elapsed) {
  polygon(ctx, '#282634', [[-18, -11], [-6, -20], [12, -20], [21, -12], [21, 8],
    [11, 17], [-18, 17]]);
  polygon(ctx, '#b4a0c5', [[-16, -10], [-5, -18], [11, -18], [19, -10]]);
  polygon(ctx, '#635576', [[11, -10], [19, -10], [19, 7], [11, 15]]);
  ctx.fillStyle = '#8b789f';
  ctx.fillRect(-16, -10, 27, 25);
  ctx.fillStyle = '#35293f';
  ctx.fillRect(-12, -4, 21, 10);
  ctx.fillStyle = '#ffb05f';
  ctx.fillRect(-8, -1, 13, 4);
  ctx.fillStyle = '#ffe2a1';
  ctx.fillRect(-4, -1, 5, 4);
  ctx.fillStyle = '#d1b6dc';
  ctx.fillRect(-13, 9, 4, 3);
  ctx.fillRect(4, 9, 4, 3);

  const glow = Math.floor(elapsed * 12) % 2;
  for (const x of [-23, 16]) {
    ctx.fillStyle = '#483c56';
    ctx.fillRect(x, 7, 7, 9);
    ctx.fillStyle = '#ac8cbb';
    ctx.fillRect(x + 1, 7, 5, 4);
    ctx.fillStyle = '#f1a75d';
    ctx.fillRect(x + 2, 17, 3, 2 + glow * 2);
  }
}

export function drawVoxelGlider(ctx, thrust, elapsed) {
  if (thrust) {
    const trail = Math.floor(elapsed * 16) % 4;
    ctx.fillStyle = '#f4b765';
    ctx.fillRect(-22 - trail, -2, 7 + trail, 4);
    ctx.fillStyle = '#fbe39d';
    ctx.fillRect(-20, -1, 5, 2);
  }
  for (const side of [-1, 1]) {
    polygon(ctx, '#2d493e', [[8, 2 * side], [1, 9 * side], [-5, 9 * side],
      [-5, 12 * side], [-11, 12 * side], [-11, 6 * side], [-8, 2 * side]]);
    polygon(ctx, '#b7dd89', [[5, 3 * side], [0, 8 * side], [-6, 8 * side],
      [-6, 11 * side], [-10, 11 * side], [-10, 7 * side], [-7, 3 * side]]);
    ctx.fillStyle = '#77a677';
    ctx.fillRect(-10, side === 1 ? 9 : -11, 4, 2);
  }
  polygon(ctx, '#476958', [[-16, -4], [8, -4], [15, -2], [15, 2], [8, 4], [-16, 4]]);
  ctx.fillStyle = '#e6f4be';
  ctx.fillRect(-10, -2, 23, 4);
  ctx.fillStyle = '#5ab7a0';
  ctx.fillRect(1, -3, 6, 6);
}
