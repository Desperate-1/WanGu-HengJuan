export const WALK_FRAMES = 4;
export const STEP_MS = 600;
export const WALK_SRC = [
  '/assets/walk/lady-walk-0.webp',
  '/assets/walk/lady-walk-1.webp',
  '/assets/walk/lady-walk-2.webp',
  '/assets/walk/lady-walk-3.webp',
];

// 一步走多远由 speed 决定；一个循环 = 两步；帧号 = 已走弧长 / 每帧位移，取整后对 4 取模
export function walkFrameDistance(speed: number): number {
  return ((speed * STEP_MS) / 1000) * 2 / WALK_FRAMES;
}

export function walkFrameIndex(arc: number, speed: number): number {
  return Math.floor(arc / walkFrameDistance(speed)) % WALK_FRAMES;
}
