import { describe, it, expect } from 'vitest';
import { seedArtifacts as fixtureArtifacts, seedDynasties as fixtureDynasties } from '../../dev/fixtures.mjs';
import { seedArtifacts, seedDynasties } from './seed';

// 守卫：dev/fixtures.mjs 是 seed.ts 的手工镜像，漂移会让本地验证失真。
describe('种子与本地 fixtures 漂移守卫', () => {
  it('朝代 id 顺序一致', () => {
    expect((fixtureDynasties as any[]).map(d => d.id)).toEqual(seedDynasties.map(d => d.id));
  });
  it('文物 id/名称/模型路由一致', () => {
    expect(fixtureArtifacts.length).toBe(seedArtifacts.length);
    const byId = new Map(seedArtifacts.map(a => [a.id, a]));
    for (const row of fixtureArtifacts as any[]) {
      const s = byId.get(row.id);
      expect(s, row.id).toBeDefined();
      expect(s!.name).toBe(row.name);
      expect(s!.modelUrl).toBe(row.model_url);
    }
  });
});
