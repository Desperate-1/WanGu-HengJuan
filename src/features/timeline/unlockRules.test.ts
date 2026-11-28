import { describe, it, expect } from 'vitest';
import { isNodeComplete, unlockedDynastyIds } from './unlockRules';
import type { Dynasty, Artifact } from '../../types';

const dyn: Dynasty[] = [
  { id: 'd1', name: '夏商周', order: 1, period: '', narrative: '', unlockCondition: '' },
  { id: 'd2', name: '秦汉', order: 2, period: '', narrative: '', unlockCondition: '' },
  { id: 'd3', name: '唐宋', order: 3, period: '', narrative: '', unlockCondition: '' },
];
const art = (id: string, dynastyId: string, hasUse: boolean): Artifact => ({
  id, dynastyId, name: id, modelUrl: '', hasUseInteraction: hasUse, license: 'p',
  infoCard: { dynasty: '', usage: '', craft: '', story: '' },
});
const arts = [art('a1', 'd1', true), art('a2', 'd1', false), art('a3', 'd2', false)];

describe('isNodeComplete（方案 §5.1 解锁判定）', () => {
  it('全部已浏览且标杆用途成功≥1次才算完成', () => {
    expect(isNodeComplete('d1', arts, { a1: true, a2: true }, { a1: 1 })).toBe(true);
    expect(isNodeComplete('d1', arts, { a1: true, a2: true }, {})).toBe(false);
    expect(isNodeComplete('d1', arts, { a1: true }, { a1: 1 })).toBe(false);
  });
  it('无标杆文物的节点只需全部浏览', () => {
    expect(isNodeComplete('d2', arts, { a3: true }, {})).toBe(true);
    expect(isNodeComplete('d2', arts, {}, {})).toBe(false);
  });
});

describe('unlockedDynastyIds（线性前缀解锁）', () => {
  it('初始只解锁首节点', () => {
    expect(unlockedDynastyIds(dyn, arts, {}, {})).toEqual(['d1']);
  });
  it('完成 d1 解锁 d2，未完成 d2 不解锁 d3', () => {
    expect(unlockedDynastyIds(dyn, arts, { a1: true, a2: true }, { a1: 1 })).toEqual(['d1', 'd2']);
  });
  it('乱序输入按 order 排序', () => {
    expect(unlockedDynastyIds([...dyn].reverse(), arts, {}, {})).toEqual(['d1']);
  });
});