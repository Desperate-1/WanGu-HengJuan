export interface WaveSample { x: number; t: number }
export interface WaveState { samples: WaveSample[]; lastFire: number }

export const initialWaveState = (): WaveState => ({ samples: [], lastFire: -Infinity });

const WINDOW_MS = 500;
const MIN_SAMPLES = 4;
const MIN_RANGE = 0.18;
const DEADBAND = 0.012;
const COOLDOWN_MS = 1000;

// 纯函数：landmarks 为单手 21 点 [x,y(,z)]，取腕点 0（缺则中指点 9）；空数组只做窗口清理
export function detectWave(landmarks: number[][], prev: WaveState, tMs: number): { detected: boolean; next: WaveState } {
  const pt = landmarks[0] ?? landmarks[9];
  const samples = prev.samples.filter(s => tMs - s.t <= WINDOW_MS);
  if (pt && Number.isFinite(pt[0])) samples.push({ x: pt[0], t: tMs });
  if (samples.length < MIN_SAMPLES || tMs - prev.lastFire < COOLDOWN_MS) {
    return { detected: false, next: { samples, lastFire: prev.lastFire } };
  }
  let min = Infinity; let max = -Infinity; let reversals = 0; let lastDir = 0;
  for (let i = 0; i < samples.length; i++) {
    min = Math.min(min, samples[i].x);
    max = Math.max(max, samples[i].x);
    if (i === 0) continue;
    const dx = samples[i].x - samples[i - 1].x;
    if (Math.abs(dx) < DEADBAND) continue;
    const dir = dx > 0 ? 1 : -1;
    if (lastDir !== 0 && dir !== lastDir) reversals++;
    lastDir = dir;
  }
  if (max - min > MIN_RANGE && reversals >= 1) {
    return { detected: true, next: { samples: [], lastFire: tMs } };
  }
  return { detected: false, next: { samples, lastFire: prev.lastFire } };
}