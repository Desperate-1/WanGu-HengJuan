import { describe, it, expect } from 'vitest';
import { ERA_GROUPS, FLAT_ERAS, ERA_ORDER, eraById, groupById, nextEraIndex, type EraId } from './eras';

// 长卷选择页与展馆页共用这一份数据：数组顺序即时间轴，缺一条或错位，
// 卷面就会「商排在夏之前」或 onSelect 的 id 反查不到朝代。
describe('朝代中心数据 FLAT_ERAS', () => {
  it('扁平数组自早到晚 11 朝，末位为清', () => {
    expect(FLAT_ERAS.map(e => e.name)).toEqual(['夏', '商', '周', '秦', '汉', '隋', '唐', '宋', '元', '明', '清']);
    expect(ERA_ORDER).toEqual(FLAT_ERAS.map(e => e.id));
    expect(ERA_ORDER[0]).toBe('xia');
    expect(ERA_ORDER[ERA_ORDER.length - 1]).toBe('qing');
  });

  it('id 唯一且 eraById 反查得回同一条', () => {
    expect(new Set(ERA_ORDER).size).toBe(ERA_ORDER.length);
    for (const id of ERA_ORDER) expect(eraById(id as EraId)?.id).toBe(id);
    expect(eraById('nope' as EraId)).toBeUndefined();
  });

  // 大时代分层：每个节点必须挂着它所属那一组的 groupSummary，左上角文案与分组表同源才不漂移。
  it('节点分组与 ERA_GROUPS 一一对应，groupSummary 逐字取自所属大时代', () => {
    expect(ERA_GROUPS.map(g => g.name)).toEqual(['夏商周', '秦汉', '隋唐', '宋元', '明清']);
    for (const era of FLAT_ERAS) {
      const group = groupById(era.groupId);
      expect(group).toBeDefined();
      expect(era.groupSummary).toBe(group?.groupSummary);
    }
    // 分组连续：同一大时代的节点必须相邻成段，否则卷面上的分段线会断
    const sequence = FLAT_ERAS.map(e => e.groupId).filter((g, i, a) => i === 0 || a[i - 1] !== g);
    expect(sequence).toEqual(['bronze', 'imperial', 'golden', 'elegant', 'late']);
  });

  it('每朝四字段齐备（name/timeline/groupSummary/logo）', () => {
    for (const era of FLAT_ERAS) {
      expect(era.name.length).toBe(1);
      expect(era.timeline).toMatch(/\d/);
      expect(era.groupSummary.length).toBeGreaterThan(4);
      // logo 是自绘 path 的 d：至少一条Move，只允许线段与弧线，不含 fill 之类样式串
      expect(era.logo.startsWith('M')).toBe(true);
      expect(era.logo).toMatch(/^[MmLlHhVvQqAaTtSsZz0-9.\s,-]+$/);
    }
    expect(new Set(FLAT_ERAS.map(e => e.logo)).size).toBe(FLAT_ERAS.length);
  });

  // 方向语义的唯一真源：顶部＝走向近现代＝下标 +1，底部＝回到远古＝下标 −1，两端夹住不外溢。
  it('nextEraIndex 上行为近现代、下行为远古，并在两端夹住', () => {
    expect(nextEraIndex(0, 1)).toBe(1);
    expect(nextEraIndex(2, -1)).toBe(1);
    expect(nextEraIndex(0, -1)).toBe(0);                                  // 已在夏，不能再向远古
    expect(nextEraIndex(FLAT_ERAS.length - 1, 1)).toBe(FLAT_ERAS.length - 1); // 已在清，不能再向近现代
  });
});
