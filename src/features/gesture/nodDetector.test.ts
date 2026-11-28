import { describe, it, expect } from 'vitest';
import { createNodDetector, nodPitchProxy } from './nodDetector';

describe('nodDetector', () => {
  it('基线→下探→回升 判一次点头', () => {
    const d = createNodDetector();
    for (let i = 0; i < 20; i++) expect(d.feed(0.5, i * 40)).toBe(false);
    expect(d.feed(0.75, 900)).toBe(false);
    expect(d.feed(0.52, 1100)).toBe(true);
  });
  it('只下探不回升不触发', () => {
    const d = createNodDetector();
    for (let i = 0; i < 20; i++) d.feed(0.5, i * 40);
    expect(d.feed(0.8, 900)).toBe(false);
    expect(d.feed(0.82, 1100)).toBe(false);
  });
  it('冷却期内不重复触发', () => {
    const d = createNodDetector();
    for (let i = 0; i < 20; i++) d.feed(0.5, i * 40);
    d.feed(0.75, 900);
    expect(d.feed(0.52, 1100)).toBe(true);
    d.feed(0.75, 1300);
    expect(d.feed(0.52, 1500)).toBe(false);
  });
  it('超窗的下探回升不触发', () => {
    const d = createNodDetector({ windowMs: 500 });
    for (let i = 0; i < 20; i++) d.feed(0.5, i * 40);
    d.feed(0.75, 900);
    expect(d.feed(0.52, 2000)).toBe(false);
  });
});

describe('nodPitchProxy', () => {
  it('鼻尖相对眼下移则 proxy 增大', () => {
    const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
    lm[33] = { x: 0.35, y: 0.4 }; lm[263] = { x: 0.65, y: 0.4 };
    lm[1] = { x: 0.5, y: 0.55 };
    const down = nodPitchProxy(lm);
    lm[1] = { x: 0.5, y: 0.7 };
    expect(nodPitchProxy(lm)).toBeGreaterThan(down);
  });
});