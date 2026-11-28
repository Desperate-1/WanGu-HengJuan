import { describe, it, expect } from 'vitest';
import { ERA_DATA } from './eras';
import { seedArtifacts } from './seed';
import { INTERACTIONS, type MotionKind, type SoundKind } from './interactions';

const MOTION_KINDS: MotionKind[] = ['steam', 'dust', 'sweep', 'spin', 'lift', 'tilt', 'unfold', 'rock', 'glow', 'shake'];
const SOUND_KINDS: SoundKind[] = ['warmWine', 'bell', 'bronzeLow', 'bronzeHigh', 'clay', 'jade', 'porcelain', 'water', 'fire', 'fabric', 'coin'];

const allArtifactIds = Object.values(ERA_DATA).flatMap(era => era.artifacts.map(a => a.id));

describe('INTERACTIONS 全 44 件覆盖', () => {
  it('ERA_CONTENT 每一件器物 id 都在表中，且总数为 44', () => {
    expect(allArtifactIds).toHaveLength(44);
    allArtifactIds.forEach(id => expect(INTERACTIONS[id], id).toBeDefined());
    expect(Object.keys(INTERACTIONS)).toHaveLength(44);
  });
  it('motions 长度 1~2 且都是合法 MotionKind', () => {
    Object.entries(INTERACTIONS).forEach(([id, it]) => {
      expect(it.motions.length, id).toBeGreaterThanOrEqual(1);
      expect(it.motions.length, id).toBeLessThanOrEqual(2);
      it.motions.forEach(m => expect(MOTION_KINDS, id).toContain(m));
    });
  });
  it('sound 合法', () => {
    Object.entries(INTERACTIONS).forEach(([id, it]) => expect(SOUND_KINDS, id).toContain(it.sound));
  });
  it('feedback 全表不重复；非 seed 条目 ≤28 字', () => {
    const texts = Object.values(INTERACTIONS).map(it => it.feedback);
    expect(new Set(texts).size).toBe(texts.length);
    Object.entries(INTERACTIONS).forEach(([id, it]) => {
      expect(it.feedback.length, id).toBeGreaterThan(0);
      if (!it.seedId) expect([...it.feedback].length, id).toBeLessThanOrEqual(28);
    });
  });
  it('只有 jue/zhong 有 seedId，且 feedback 用 seed 原文', () => {
    const withSeed = Object.entries(INTERACTIONS).filter(([, it]) => it.seedId).map(([id]) => id);
    expect(withSeed.sort()).toEqual(['jue', 'zhong']);
    expect(INTERACTIONS.jue.seedId).toBe('a1');
    expect(INTERACTIONS.zhong.seedId).toBe('a2');
    expect(INTERACTIONS.jue.feedback).toBe(seedArtifacts.find(a => a.id === 'a1')!.gestureAction!.feedbackText);
    expect(INTERACTIONS.zhong.feedback).toBe(seedArtifacts.find(a => a.id === 'a2')!.gestureAction!.feedbackText);
  });
});