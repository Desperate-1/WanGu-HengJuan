import { describe, it, expect } from 'vitest';
import { ERA_GROUPS, ERA_ORDER, eraById } from './eras';
import { SCROLL_GROUPS, SCROLL_SEGMENTS, cnNumber, isScrollComplete, visitedCount } from './scroll';

// 长卷数据只从 eras.ts 派生：段序、组名、颜色、logo 逐条钉住，绝不漂移。
describe('scroll 长卷收集数据', () => {
  it('11 段且顺序与 ERA_ORDER 一致', () => {
    expect(SCROLL_SEGMENTS).toHaveLength(11);
    expect(SCROLL_SEGMENTS.map(s => s.eraId)).toEqual(ERA_ORDER);
  });

  it('每段 name/themeColor/logo 与 eraById 逐条相等，组名同源', () => {
    for (const seg of SCROLL_SEGMENTS) {
      const era = eraById(seg.eraId)!;
      expect(seg.name).toBe(era.name);
      expect(seg.themeColor).toBe(era.themeColor);
      expect(seg.logo).toBe(era.logo);
      expect(seg.groupId).toBe(era.groupId);
      expect(seg.groupName).toBe(ERA_GROUPS.find(g => g.id === era.groupId)!.name);
    }
  });

  it('5 组且组名逐字取自 ERA_GROUPS，段数 [3,2,2,2,2]', () => {
    expect(SCROLL_GROUPS).toHaveLength(5);
    expect(SCROLL_GROUPS.map(g => g.name)).toEqual(ERA_GROUPS.map(g => g.name));
    expect(SCROLL_GROUPS.map(g => g.groupId)).toEqual(ERA_GROUPS.map(g => g.id));
    expect(SCROLL_GROUPS.map(g => g.segments.length)).toEqual([3, 2, 2, 2, 2]);
    expect(SCROLL_GROUPS.flatMap(g => g.segments.map(s => s.eraId))).toEqual(ERA_ORDER);
  });

  it('visitedCount/isScrollComplete：空表 0/false，全亮 11/true', () => {
    expect(visitedCount({})).toBe(0);
    expect(isScrollComplete({})).toBe(false);
    const full = Object.fromEntries(ERA_ORDER.map(id => [id, '2026-11-22T00:00:00.000Z']));
    expect(visitedCount(full)).toBe(11);
    expect(isScrollComplete(full)).toBe(true);
  });

  it('含脏 id / 非字符串值时只算有效项', () => {
    const dirty = {
      foo: '2026-11-22T00:00:00.000Z',
      xia: '2026-11-22T00:00:00.000Z',
      tang: 123 as unknown as string,
      qin: '2026-11-22T00:00:00.000Z',
    };
    expect(visitedCount(dirty)).toBe(2);
    expect(isScrollComplete(dirty)).toBe(false);
  });

  it('cnNumber：1→一、10→十、11→十一', () => {
    expect(cnNumber(1)).toBe('一');
    expect(cnNumber(10)).toBe('十');
    expect(cnNumber(11)).toBe('十一');
    expect(cnNumber(0)).toBe('零');
  });

  it('cnNumber 超界回落为阿拉伯数字字符串', () => {
    expect(cnNumber(12)).toBe('12');
    expect(cnNumber(-1)).toBe('-1');
  });
});