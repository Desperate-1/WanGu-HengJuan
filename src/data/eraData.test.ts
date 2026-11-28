import { describe, it, expect } from 'vitest';
import { ERA_ORDER, FLAT_ERAS, ERA_DATA, eraDataById, seedModelByEraArtifact, type EraId } from './eras';
import { seedArtifacts } from './seed';

// 展馆页（ArtifactView）与圆盘（Astrolabe）只读 ERA_DATA：这张表缺一条朝代、少一件器物、
// 主题色写成纯白，页面不会报错，只会安静地显示成错的样子。故把「形状」在此钉死。
describe('朝代细化数据 ERA_DATA', () => {
  it('十一朝齐备，且与长卷 FLAT_ERAS 同源（name/timeline/themeColor 逐条一致）', () => {
    expect(Object.keys(ERA_DATA)).toEqual(ERA_ORDER);
    for (const era of FLAT_ERAS) {
      const d = ERA_DATA[era.id as EraId];
      expect(d.id).toBe(era.id);
      expect(d.eraName).toBe(era.name);
      expect(d.timeline).toBe(era.timeline);
      expect(d.themeColor).toBe(era.themeColor);   // 主题色只在卷面存一份
      expect(d.desc.length).toBeGreaterThan(6);
    }
  });

  it('每朝不少于四件器物，签面两字可读、卡面四项齐备', () => {
    for (const id of ERA_ORDER) {
      const d = ERA_DATA[id];
      expect(d.artifacts.length, id).toBeGreaterThanOrEqual(4);
      for (const a of d.artifacts) {
        expect(a.label.length, id).toBeGreaterThanOrEqual(2);   // 圆盘只取前两字上签
        expect(a.dynasty.length, `${id}/${a.id}`).toBeGreaterThan(0);   // 单字朝代名（商／周）合法
        for (const field of [a.usage, a.craft]) expect(field.length, `${id}/${a.id}`).toBeGreaterThan(1);
        expect(a.story.length, `${id}/${a.id}`).toBeGreaterThan(8);   // 故事至少成句，不能是半行占位
      }
    }
  });

  // 器物 id 既当 React key，又是 3D 模型桥表的键；跨朝重名会让两朝圆盘互相误选。
  it('器物 id 跨朝代全局唯一', () => {
    const all = ERA_ORDER.flatMap(id => ERA_DATA[id].artifacts.map(a => a.id));
    expect(new Set(all).size).toBe(all.length);
  });

  // 铁律 1：不得出现纯白、纯黑与高饱和荧光亮色。通道上下限是这条铁律唯一可机械核对的形式
  //（天青一类较浅的主题色只落在细线与大字高亮上，不用于正文）。
  it('主题色为 #RRGGBB、互不相同，且各通道都在矿物色区间内', () => {
    const colors = ERA_ORDER.map(id => ERA_DATA[id].themeColor);
    expect(new Set(colors).size).toBe(colors.length);
    for (const c of colors) {
      expect(c).toMatch(/^#[0-9A-F]{6}$/);
      for (let i = 1; i < 7; i += 2) {
        const v = parseInt(c.slice(i, i + 2), 16);
        expect(v, c).toBeGreaterThanOrEqual(0x20);   // 不到纯黑
        expect(v, c).toBeLessThanOrEqual(0xd0);      // 不到近白／荧光亮
      }
    }
  });

  // 桥表两边都要指得到东西：key 写错→模型永不出现；value 写错→右列白屏。
  it('3D 模型桥表的 key 是真实器物 id，value 是真实种子文物', () => {
    const known = new Set(ERA_ORDER.flatMap(id => ERA_DATA[id].artifacts.map(a => a.id)));
    for (const [eraArtifact, seedId] of Object.entries(seedModelByEraArtifact)) {
      expect(known.has(eraArtifact), eraArtifact).toBe(true);
      expect(seedArtifacts.some(a => a.id === seedId), `${eraArtifact}→${seedId}`).toBe(true);
    }
  });

  it('查不到的朝代 id 回落夏，展馆不空转', () => {
    expect(eraDataById('nope').id).toBe('xia');
    expect(eraDataById('').id).toBe('xia');
    expect(eraDataById('qing').eraName).toBe('清');
  });
});
