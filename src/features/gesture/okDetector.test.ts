import { describe, it, expect } from 'vitest';
import { isOkShape, createOkStreakDetector } from './okDetector';

// 21 点手模：腕(0)在原点，中指 MCP(9) 在 (0,0.5) 定义手掌尺寸
function hand(ok: boolean) {
  const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
  lm[0] = { x: 0, y: 0 }; lm[9] = { x: 0, y: 0.5 };
  lm[4] = ok ? { x: 0.1, y: 0.4 } : { x: -0.3, y: 0.2 };
  lm[8] = ok ? { x: 0.12, y: 0.42 } : { x: 0.05, y: 0.9 };
  // 中指/无名/小指伸展：tip 比 pip 离腕更远
  for (const [tip, pip] of [[12, 10], [16, 14], [20, 18]]) {
    lm[pip] = { x: 0.1, y: 0.55 }; lm[tip] = { x: 0.12, y: 0.85 };
  }
  return lm;
}

describe('isOkShape', () => {
  it('拇指尖食指尖捏合且余指伸展判 OK', () => { expect(isOkShape(hand(true))).toBe(true); });
  it('张开手不判 OK', () => { expect(isOkShape(hand(false))).toBe(false); });
});

describe('createOkStreakDetector', () => {
  it('连续 5 帧稳定才触发，触发后冷却', () => {
    const d = createOkStreakDetector(5, 1000);
    for (let i = 0; i < 4; i++) expect(d.feed(true, i * 50)).toBe(false);
    expect(d.feed(true, 200)).toBe(true);
    expect(d.feed(true, 250)).toBe(false);
  });
  it('中断重置连击', () => {
    const d = createOkStreakDetector(5, 1000);
    d.feed(true, 0); d.feed(true, 50); d.feed(false, 100);
    for (let i = 0; i < 4; i++) expect(d.feed(true, 150 + i * 50)).toBe(false);
    expect(d.feed(true, 400)).toBe(true);
  });
});