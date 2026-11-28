import { describe, it, expect } from 'vitest';
import type { Artifact } from './types';
describe('类型契约冒烟', () => {
  it('Artifact 结构可构造', () => {
    const a: Artifact = {
      id: 'x', dynastyId: 'd', name: 'n', modelUrl: '/m.glb',
      infoCard: { dynasty: '商', usage: '礼器', craft: '范铸', story: '占位' },
      hasUseInteraction: false, license: 'placeholder',
    };
    expect(a.infoCard.dynasty).toBe('商');
  });
});