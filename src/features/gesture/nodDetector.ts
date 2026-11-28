export interface Point { x: number; y: number }

export function nodPitchProxy(lm: Point[]): number {
  const eyeMidY = (lm[33].y + lm[263].y) / 2;
  const eyeDist = Math.hypot(lm[263].x - lm[33].x, lm[263].y - lm[33].y) || 1e-6;
  return (lm[1].y - eyeMidY) / eyeDist;
}

export function createNodDetector(cfg: { dipDelta?: number; returnDelta?: number; windowMs?: number; cooldownMs?: number } = {}) {
  const { dipDelta = 0.15, returnDelta = 0.08, windowMs = 1500, cooldownMs = 1000 } = cfg;
  let baseline: number | null = null;
  let samples = 0; let sum = 0;
  let dippedAt: number | null = null;
  let lastFire = -Infinity;
  return {
    feed(proxy: number, tMs: number): boolean {
      if (samples < 20) { sum += proxy; samples++; baseline = sum / samples; return false; }
      baseline = baseline! * 0.95 + proxy * 0.05;
      if (tMs - lastFire < cooldownMs) return false;
      if (dippedAt === null) {
        if (proxy > baseline + dipDelta) dippedAt = tMs;
        return false;
      }
      if (tMs - dippedAt > windowMs) { dippedAt = null; return false; }
      if (proxy < baseline + returnDelta) { dippedAt = null; lastFire = tMs; return true; }
      return false;
    },
    reset() { baseline = null; samples = 0; sum = 0; dippedAt = null; lastFire = -Infinity; },
  };
}