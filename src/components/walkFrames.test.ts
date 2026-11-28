import { describe, expect, it } from 'vitest';
import { STEP_MS, WALK_FRAMES, walkFrameDistance, walkFrameIndex } from './walkFrames';

const SPEED = 215.68;

describe('walkFrames', () => {
  it('arc=0 → 帧 0', () => {
    expect(walkFrameIndex(0, SPEED)).toBe(0);
  });

  it('arc 递增帧序 0,1,2,3,0… 回绕', () => {
    const d = walkFrameDistance(SPEED);
    const seq = Array.from({ length: 9 }, (_, i) => walkFrameIndex(i * d + d / 2, SPEED));
    expect(seq).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 0]);
  });

  it('arc 递减帧号递减（模 4 回绕）', () => {
    const d = walkFrameDistance(SPEED);
    const seq = Array.from({ length: 5 }, (_, i) => walkFrameIndex((8 - i) * d + d / 2, SPEED));
    expect(seq).toEqual([0, 3, 2, 1, 0]);
  });

  it('arc 极大不越界（恒 0..3）', () => {
    for (const arc of [1e6, 1e9, 123456789.5]) {
      const f = walkFrameIndex(arc, SPEED);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(WALK_FRAMES);
    }
  });

  it('speed≈215.68 时相邻两次触地（帧 0→2）间隔 ≈600ms', () => {
    const d = walkFrameDistance(SPEED);
    const ms = ((2 * d) / SPEED) * 1000;
    expect(Math.abs(ms - STEP_MS)).toBeLessThan(1);
  });

  it('speed 翻倍则每帧位移翻倍', () => {
    expect(walkFrameDistance(SPEED * 2)).toBeCloseTo(walkFrameDistance(SPEED) * 2, 9);
  });
});
