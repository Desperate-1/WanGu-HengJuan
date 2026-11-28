import { describe, it, expect } from 'vitest';
import { ERA_GROUPS, ERA_ORDER, eraById, type EraId } from './eras';
import { PHASE_DATA, PHASE_COUNT, nextPhaseIndex, phaseThemeColor, phaseCharacter, phaseIndexOfEra, type PhaseBuilding } from './phases';

// 立体书横卷的数据守卫：阶段表与 eras.ts 必须同源——建筑纸片合起来恰为 11 朝时间轴，
// 主角五卷同一只，坐标/层序/倍率落在可渲染区间，主题色仍只从 FLAT_ERAS 取。
describe('阶段数据 PHASE_DATA', () => {
  it('恰 5 阶段，phaseId 连续，名称与分组逐字取自 ERA_GROUPS', () => {
    expect(PHASE_COUNT).toBe(5);
    expect(PHASE_DATA.map(p => p.phaseId)).toEqual([0, 1, 2, 3, 4]);
    expect(PHASE_DATA.map(p => p.phaseName)).toEqual(ERA_GROUPS.map(g => g.name));
    expect(PHASE_DATA.map(p => p.groupId)).toEqual(ERA_GROUPS.map(g => g.id));
  });

  it('建筑纸片合起来恰为 11 朝时间轴，名字逐字等于 FLAT_ERAS', () => {
    const buildings = PHASE_DATA.flatMap(p => p.items.filter((i): i is PhaseBuilding => i.type === 'building'));
    expect(buildings.map(b => b.eraId)).toEqual(ERA_ORDER);
    for (const b of buildings) {
      expect(b.name).toBe(eraById(b.eraId)?.name);
      expect(b.img).toMatch(/\.png$/);
    }
    // 每阶段 2~3 张建筑：夏商周三朝、其余各两朝
    expect(PHASE_DATA.map(p => p.items.filter(i => i.type === 'building').length)).toEqual([3, 2, 2, 2, 2]);
  });

  it('每阶段恰一只主角，五卷逐字相同且 z 最高（常驻最靠前）', () => {
    const heroes = PHASE_DATA.map(phaseCharacter);
    for (const h of heroes) expect(h).toEqual(heroes[0]);
    for (const p of PHASE_DATA) {
      const chars = p.items.filter(i => i.type === 'character');
      expect(chars).toHaveLength(1);
      const maxOther = Math.max(...p.items.filter(i => i.type !== 'character').map(i => i.z));
      expect(chars[0].z).toBeGreaterThan(maxOther);
    }
  });

  it('每阶段 ≥1 张文物小纸片，id 卷内唯一，纯装饰（无 eraId）', () => {
    for (const p of PHASE_DATA) {
      const arts = p.items.filter(i => i.type === 'artifact');
      expect(arts.length).toBeGreaterThanOrEqual(1);
      expect(new Set(arts.map(a => a.id)).size).toBe(arts.length);
      for (const a of arts) {
        expect(a.type).toBe('artifact');
        expect((a as { eraId?: string }).eraId).toBeUndefined();
        expect(a.name.length).toBeGreaterThan(0);
      }
    }
  });

  it('坐标为百分比且不越界，z/scale/rotateZ 落在可渲染区间', () => {
    const pct = (v: string) => /^\d+(\.\d+)?%$/.test(v) && parseFloat(v) >= 0 && parseFloat(v) <= 100;
    for (const p of PHASE_DATA) {
      for (const i of p.items) {
        expect(pct(i.x)).toBe(true);
        expect(pct(i.y)).toBe(true);
        expect(i.z).toBeGreaterThanOrEqual(0);
        expect(i.z).toBeLessThanOrEqual(60);
        if (i.scale !== undefined) { expect(i.scale).toBeGreaterThanOrEqual(0.6); expect(i.scale).toBeLessThanOrEqual(1.3); }
        if (i.rotateZ !== undefined) expect(Math.abs(i.rotateZ)).toBeLessThanOrEqual(3);
      }
    }
  });

  it('nextPhaseIndex 夹在两端，phaseThemeColor 取自该阶段末张建筑的朝代色', () => {
    expect(nextPhaseIndex(0, -1)).toBe(0);
    expect(nextPhaseIndex(PHASE_COUNT - 1, 1)).toBe(PHASE_COUNT - 1);
    expect(nextPhaseIndex(2, 1)).toBe(3);
    expect(nextPhaseIndex(2, -1)).toBe(1);
    // 夏商周→周漆红、秦汉→汉绛褐、隋唐→唐朱砂、宋元→元钴蓝、明清→清松绿
    expect(PHASE_DATA.map(phaseThemeColor)).toEqual(['#8A3324', '#6B3F3A', '#C83C23', '#3B546E', '#627254']);
    for (const p of PHASE_DATA) {
      const buildings = p.items.filter((i): i is PhaseBuilding => i.type === 'building');
      const last = buildings[buildings.length - 1];
      expect(phaseThemeColor(p)).toBe(eraById(last.eraId as EraId)?.themeColor);
    }
  });

  it('每个朝代恰属于一页，phaseIndexOfEra 反查与页面顺序自洽', () => {
    for (let p = 0; p < PHASE_DATA.length; p++) {
      const buildings = PHASE_DATA[p].items.filter((i): i is PhaseBuilding => i.type === 'building');
      for (const b of buildings) expect(phaseIndexOfEra(b.eraId)).toBe(p);
    }
    expect(ERA_ORDER.map(phaseIndexOfEra)).toEqual([0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect(phaseIndexOfEra('not-an-era')).toBe(0);
  });
});