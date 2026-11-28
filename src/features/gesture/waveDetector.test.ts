import { describe, it, expect } from 'vitest';
import { detectWave, initialWaveState, type WaveState } from './waveDetector';

const hand = (x: number): number[][] => Array.from({ length: 21 }, () => [x, 0.5]);

const feedSeq = (xs: number[], stepMs = 60): boolean => {
  let state: WaveState = initialWaveState();
  let fired = false;
  xs.forEach((x, i) => {
    const r = detectWave(hand(x), state, i * stepMs);
    state = r.next;
    if (r.detected) fired = true;
  });
  return fired;
};

describe('detectWave 拂尘手势', () => {
  it('左右往复（幅度 >0.18、500ms 内）判一次挥手', () => {
    expect(feedSeq([0.3, 0.4, 0.5, 0.6, 0.7, 0.6, 0.5, 0.4])).toBe(true);
  });
  it('右起左回同样触发', () => {
    expect(feedSeq([0.7, 0.6, 0.5, 0.4, 0.3, 0.4, 0.5])).toBe(true);
  });
  it('静止不触发', () => {
    expect(feedSeq([0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5])).toBe(false);
  });
  it('单向平移不触发', () => {
    expect(feedSeq([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8])).toBe(false);
  });
  it('点数不足不触发', () => {
    expect(feedSeq([0.3, 0.7, 0.3])).toBe(false);
  });
  it('幅度不足 0.18 不触发', () => {
    expect(feedSeq([0.5, 0.55, 0.6, 0.55, 0.5, 0.55])).toBe(false);
  });
  it('超出 500ms 窗口的往复不触发', () => {
    expect(feedSeq([0.3, 0.7, 0.3, 0.7], 300)).toBe(false);
  });
  it('触发后冷却期内不重复触发', () => {
    let state = initialWaveState();
    const xs = [0.3, 0.4, 0.5, 0.6, 0.7, 0.6, 0.5, 0.4, 0.3, 0.4, 0.5, 0.6, 0.7, 0.6];
    let fires = 0;
    xs.forEach((x, i) => {
      const r = detectWave(hand(x), state, i * 60);
      state = r.next;
      if (r.detected) fires++;
    });
    expect(fires).toBe(1);
  });
  it('空 landmarks（手未入镜）只清窗口不触发', () => {
    let state = initialWaveState();
    for (let i = 0; i < 10; i++) {
      const r = detectWave([], state, i * 60);
      state = r.next;
      expect(r.detected).toBe(false);
    }
  });
  it('纯函数：不修改传入的 prev 状态', () => {
    const prev = initialWaveState();
    detectWave(hand(0.5), prev, 100);
    expect(prev.samples).toHaveLength(0);
  });
});