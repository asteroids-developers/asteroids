const MISSION_COLORS = {
  classic: { outline: '#8bf2c0', fill: '#163c33', flame: '#ffbc7c' },
  pink: { outline: '#fff0fa', fill: '#ed2595', flame: '#ffb5e1' },
};

// These hulls stay within the original ship's footprint. Skins are visual only.
export const SHIP_SKINS = [
  {
    id: 'mission',
    name: 'По миссии',
    description: 'Классический корпус в цветах выбранной миссии.',
    hull: [[18, 0], [-11, -11], [-6, 0], [-11, 11]],
  },
  {
    id: 'polaris',
    name: 'Полярис',
    description: 'Ледяное свечение и острый силуэт разведчика.',
    colors: { outline: '#8feaff', fill: '#153b51', flame: '#c3f6ff' },
    hull: [[18, 0], [-8, -9], [-11, -4], [-5, 0], [-11, 4], [-8, 9]],
    detail: [[10, 0], [-2, -3], [-2, 3], [10, 0]],
  },
  {
    id: 'phoenix',
    name: 'Феникс',
    description: 'Янтарный корпус, стреловидные крылья и огненный след.',
    colors: { outline: '#ffca7a', fill: '#56311c', flame: '#ff8b61' },
    hull: [[18, 0], [-2, -5], [-11, -11], [-8, -2], [-4, 0], [-8, 2], [-11, 11], [-2, 5]],
    detail: [[8, 0], [-3, -3], [-1, 0], [-3, 3]],
  },
  {
    id: 'orchid',
    name: 'Орхидея',
    description: 'Сиреневый свет и двойное хвостовое оперение.',
    colors: { outline: '#d9b5ff', fill: '#3c2858', flame: '#f0b7ff' },
    hull: [[18, 0], [3, -6], [-9, -11], [-11, -6], [-4, -3], [-7, 0], [-4, 3], [-11, 6], [-9, 11], [3, 6]],
    detail: [[9, 0], [1, -3], [-2, 0], [1, 3], [9, 0]],
  },
];

export function getShipSkin(id) {
  return SHIP_SKINS.find(skin => skin.id === id) || SHIP_SKINS[0];
}

function trace(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
}

// Draw at the local origin, pointing right, in both the arena and the hangar.
export function drawShip(ctx, { skinId = 'mission', theme = 'classic', thrust = false, elapsed = 0 } = {}) {
  const skin = getShipSkin(skinId);
  const colors = skin.colors || (theme === 'pink' ? MISSION_COLORS.pink : MISSION_COLORS.classic);
  ctx.save();
  if (thrust) {
    ctx.strokeStyle = colors.flame;
    ctx.lineWidth = 1.5;
    trace(ctx, [[-10, -5], [-23 - Math.sin(elapsed * 45) * 5, 0], [-10, 5]]);
    ctx.stroke();
  }
  ctx.strokeStyle = colors.outline;
  ctx.fillStyle = colors.fill;
  ctx.lineWidth = 2;
  trace(ctx, skin.hull);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (skin.detail) {
    ctx.lineWidth = 1;
    trace(ctx, skin.detail);
    ctx.stroke();
  }
  ctx.restore();
}
