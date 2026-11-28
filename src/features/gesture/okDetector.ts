import type { Point } from './nodDetector';
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function isOkShape(lm: Point[]): boolean {
  const palm = dist(lm[0], lm[9]) || 1e-6;
  const pinch = dist(lm[4], lm[8]) / palm < 0.35;
  const extended = [[12, 10], [16, 14], [20, 18]]
    .filter(([tip, pip]) => dist(lm[tip], lm[0]) > dist(lm[pip], lm[0]) * 1.1).length;
  return pinch && extended >= 2;
}

export function createOkStreakDetector(streak = 5, cooldownMs = 1000) {
  let count = 0; let lastFire = -Infinity;
  return {
    feed(ok: boolean, tMs: number): boolean {
      if (tMs - lastFire < cooldownMs) { count = 0; return false; }
      count = ok ? count + 1 : 0;
      if (count >= streak) { count = 0; lastFire = tMs; return true; }
      return false;
    },
    reset() { count = 0; lastFire = -Infinity; },
  };
}