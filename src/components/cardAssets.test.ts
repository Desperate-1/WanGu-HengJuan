import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { FLAT_ERAS, ERA_GROUPS } from '../data/eras';
import { PHASE_DATA, type PhaseArtifact } from '../data/phases';

const cardsDir = join(process.cwd(), 'public', 'assets', 'cards');

describe('朝代卡面素材（public/assets/cards）', () => {
  it('11 朝各有一张大卡插画', () => {
    expect(FLAT_ERAS).toHaveLength(11);
    for (const era of FLAT_ERAS) {
      expect(existsSync(join(cardsDir, `${era.id}.webp`)), `${era.id}.webp 缺失`).toBe(true);
    }
  });

  it('选择页的 10 件小物件各有一张图', () => {
    const artifacts = PHASE_DATA.flatMap(p => p.items).filter(
      (i): i is PhaseArtifact => i.type === 'artifact',
    );
    expect(artifacts).toHaveLength(10);
    for (const a of artifacts) {
      expect(existsSync(join(cardsDir, 'artifacts', `${a.id}.webp`)), `${a.id}.webp 缺失`).toBe(true);
    }
  });

  it('五个阶段各有山、云两张背景图', () => {
    expect(ERA_GROUPS).toHaveLength(5);
    for (const g of ERA_GROUPS) {
      for (const side of ['hill', 'cloud'] as const) {
        const p = join(cardsDir, 'bg', `bg-${side}-${g.id}.webp`);
        expect(existsSync(p), `bg-${side}-${g.id}.webp 缺失`).toBe(true);
      }
    }
  });

  it('文件名只用小写字母与连字符', () => {
    const names = [
      ...FLAT_ERAS.map(e => `${e.id}.webp`),
      ...ERA_GROUPS.flatMap(g => [`bg-hill-${g.id}.webp`, `bg-cloud-${g.id}.webp`]),
    ];
    for (const n of names) expect(/^[a-z-]+\.webp$/.test(n)).toBe(true);
  });
});